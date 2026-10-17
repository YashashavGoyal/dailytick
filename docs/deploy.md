# AWS Cloud Deployment Guide — DailyTick (Step-by-Step)
## Deploying a Scalable, Multi-AZ 3-Tier Web Application on AWS

* **Student / Author**: Yashashav Goyal
* **Project**: DailyTick — Eisenhower Matrix Todo Platform
* **GitHub Repository**: [https://github.com/YashashavGoyal/dailytick.git](https://github.com/YashashavGoyal/dailytick.git)
* **AWS Region**: `ap-south-1` (Asia Pacific - Mumbai)

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Internet["🌐 Public Internet"]
        Users["Users / Clients"]
    end

    subgraph AWSCloud["AWS Region: ap-south-1 (Mumbai)"]
        R53["Amazon Route 53\nDNS Hosted Zone & Alias A-Record"]

        subgraph VPC["VPC: dailytick-vpc (10.0.0.0/16)"]
            IGW["Internet Gateway: dailytick-igw"]

            subgraph PublicSubnets["Public Subnets (Web & Ingress Tier)"]
                Subnet1["public-subnet-1 (10.0.1.0/24)\nAZ: ap-south-1a"]
                Subnet2["public-subnet-2 (10.0.2.0/24)\nAZ: ap-south-1b"]
                ALB["Application Load Balancer (dailytick-alb)\nHTTP Listener :80"]
            end

            subgraph AppTier["App Tier (Compute & Auto Scaling)"]
                ASG["Auto Scaling Group (dailytick-asg)\nMin: 1 | Desired: 1 | Max: 3\nTarget Tracking CPU: 70%"]
                EC2_1["EC2 Instance (t3.small / Ubuntu 24.04)\nDocker Container :3000"]
                EC2_2["EC2 Auto Scaled Instance\nDocker Container :3000"]
            end

            subgraph DatabaseTier["Database Tier (Private Subnets)"]
                PrivSubnet1["private-subnet-1 (10.0.3.0/24)\nAZ: ap-south-1a"]
                PrivSubnet2["private-subnet-2 (10.0.4.0/24)\nAZ: ap-south-1b"]
                RDS[("AWS RDS PostgreSQL 16 (dailytick-db)\nPort 5432 (SSL Enforced)\nSingle-AZ Free Tier")]
            end

            subgraph Observability["Monitoring & Alerts"]
                CW["CloudWatch Alarms\n(dailytick-high-cpu-alert)"]
                SNS["Amazon SNS Topic\n(dailytick-alerts)"]
            end
        end
    end

    Users -->|DNS Resolution| R53
    R53 -.->|Alias Target| ALB
    Users -->|HTTP :80| IGW --> ALB
    ALB -->|Forward / Health Check /health| EC2_1
    ALB -.->|Load Balanced Traffic| EC2_2
    ASG -->|Manages| EC2_1
    ASG -.->|Scales out| EC2_2
    EC2_1 -->|PostgreSQL :5432 + SSL| RDS
    EC2_2 -->|PostgreSQL :5432 + SSL| RDS
    ASG -.->|CPU Metrics| CW
    CW -->|Trigger Threshold > 70%| SNS -->|Email Alert| Users
```

---

## PHASE 1: VPC SETUP

### Steps:
1. Go to **VPC** → **Create VPC**
   * **Name**: `dailytick-vpc`
   * **IPv4 CIDR**: `10.0.0.0/16`
   * **Region**: `ap-south-1` (Mumbai)
2. Create **4 Subnets** across 2 Availability Zones (`ap-south-1a` & `ap-south-1b`):
   * `public-subnet-1` (`10.0.1.0/24`, `ap-south-1a`) — Ingress / ALB
   * `public-subnet-2` (`10.0.2.0/24`, `ap-south-1b`) — Ingress / ALB
   * `private-subnet-1` (`10.0.3.0/24`, `ap-south-1a`) — RDS Database
   * `private-subnet-2` (`10.0.4.0/24`, `ap-south-1b`) — RDS Database
3. Create **Internet Gateway** (`dailytick-igw`) → Attach to `dailytick-vpc`
4. Configure **Route Table** (`dailytick-public-rt`):
   * Route: `0.0.0.0/0` → `dailytick-igw`
   * Associate public subnets (`public-subnet-1` & `public-subnet-2`)

### Evidence:
![VPC Resource Map](../screenshots/vpc-resource-map.png)
*Figure 1.1: VPC Resource Map showing subnets, route tables, and Internet Gateway.*

![Public Route Table](../screenshots/rt.png)
*Figure 1.2: Public Route Table routes pointing 0.0.0.0/0 to Internet Gateway (IGW).*

---

## PHASE 2: RDS SETUP

### Steps:
1. Create Security Groups with chained least-privilege firewalls:
   * **`alb-sg`**: Allow Port 80 (HTTP) & Port 443 (HTTPS) from `0.0.0.0/0`
   * **`ec2-app-sg`**: Allow Port 80 from `alb-sg` only; Allow Port 22 from Admin IP
   * **`rds-db-sg`**: Allow Port 5432 (PostgreSQL) from `ec2-app-sg` only (Zero public exposure)
2. Create DB Subnet Group: `dailytick-db-subnets` (including `private-subnet-1` and `private-subnet-2`)
3. Go to **RDS** → **Create Database** (**Full Configuration**):
   * **Engine**: PostgreSQL 16 (Upgraded for DailyTick JSONB, UUID & Drizzle ORM)
   * **Templates**: Free tier | **Deployment**: Single-AZ DB instance deployment
   * **Settings**: DB identifier: `dailytick-db` | Master username: `postgres` | Password configured
   * **Instance class**: `db.t3.micro` (Free Tier eligible)
   * **Connectivity**: VPC: `dailytick-vpc` | Subnet group: `dailytick-db-subnets` | Public access: `No`
   * **Security Group**: `rds-db-sg` (Allowing Port 5432 only from EC2)
   * **Additional Configuration**: Initial database name: `dailytick`

### Evidence:
![Chained Security Groups](../screenshots/all-three-sg.png)
*Figure 2.1: Chained Security Groups (alb-sg, ec2-app-sg, rds-db-sg).*

![RDS Security Group Rules](../screenshots/rds-sg.png)
*Figure 2.2: RDS Security Group inbound rule allowing PostgreSQL Port 5432 from ec2-app-sg.*

![RDS Database Details](../screenshots/rdb.png)
*Figure 2.3: Amazon RDS PostgreSQL instance (dailytick-db) running and Available.*

---

## PHASE 3: EC2 SETUP & CONTAINER DEPLOYMENT

### Steps:
1. Launch Base EC2 Instance (`dailytick-app-server`):
   * **AMI**: Ubuntu Server 24.04 LTS | **Instance Type**: `t3.small` (Free Tier eligible, 2 vCPUs, 2 GiB RAM)
   * **VPC**: `dailytick-vpc` | **Subnet**: `public-subnet-1` | **Auto-assign public IP**: `Enable`
   * **Security Group**: `ec2-app-sg` (Allowing Port 22 SSH & Port 80 HTTP)
2. Connect via SSH:
   ```bash
   ssh -i dailytick-key.pem ubuntu@<EC2-PUBLIC-IP>
   ```
3. Install Docker:
   ```bash
   sudo apt update && sudo apt install -y docker.io git curl
   sudo systemctl enable --now docker
   ```
4. Deploy Application & Apply Migrations:
   ```bash
   git clone https://github.com/YashashavGoyal/dailytick.git
   cd dailytick

   # Apply Drizzle migrations with SSL
   DATABASE_URL='postgresql://postgres:DailyTick2026Secure!@dailytick-db.cxs20esu8ybh.ap-south-1.rds.amazonaws.com:5432/dailytick?sslmode=no-verify' npm run db:migrate

   # Build production Docker container
   sudo docker build -t dailytick-app .

   # Run container mapping host port 80 to container port 3000
   sudo docker run -d \
     --name dailytick \
     --restart unless-stopped \
     -p 80:3000 \
     -e DATABASE_URL='postgresql://postgres:DailyTick2026Secure!@dailytick-db.cxs20esu8ybh.ap-south-1.rds.amazonaws.com:5432/dailytick?sslmode=no-verify' \
     -e JWT_SECRET='daily-tick-super-secure-jwt-key-2026' \
     -e PORT=3000 \
     -e HOST=0.0.0.0 \
     dailytick-app
   ```
5. Verify health check:
   ```bash
   curl http://localhost/health
   # Returns: {"status":"ok","timestamp":"...","database":"connected","environment":"production"}
   ```

### Evidence:
![EC2 Instances](../screenshots/ec2-with-bassian-host.png)
*Figure 3.1: Running EC2 instances showing app server and bastion access.*

![Docker & Health Check](../screenshots/health-n-docker-check-in-instance.png)
*Figure 3.2: Terminal output verifying running Docker container and healthy /health response.*

---

## PHASE 4: CREATE AMI

### Steps:
1. Go to **EC2** → **Instances** → Select `dailytick-app-server`
2. **Actions** → **Image and templates** → **Create image**
   * **Image name**: `dailytick-ami-v1`
   * **Description**: `DailyTick Ubuntu production image with pre-baked Docker container`
3. Wait for AMI Status to become **Available**

### Evidence:
![Amazon Machine Image](../screenshots/ami.png)
*Figure 4.1: Amazon Machine Image (dailytick-ami-v1) created and Available.*

---

## PHASE 5: LOAD BALANCER

### Steps:
1. Create Target Group (`dailytick-tg`):
   * **Target type**: Instances | **Protocol**: HTTP | **Port**: 80 | **VPC**: `dailytick-vpc`
   * **Health check path**: `/health` (Database-aware health verification endpoint)
2. Create Application Load Balancer (`dailytick-alb`):
   * **Scheme**: Internet-facing | **IP address type**: IPv4
   * **VPC**: `dailytick-vpc` | **Subnets**: `public-subnet-1` & `public-subnet-2` across 2 AZs
   * **Security Group**: `alb-sg` (Port 80/443 open to internet)
   * **Listeners**: HTTP Port 80 → Forward to Target Group `dailytick-tg`
3. Copy ALB DNS Name: `dailytick-alb-xxxxxxxxxx.ap-south-1.elb.amazonaws.com`

### Evidence:
![Target Group Health](../screenshots/tg.png)
*Figure 5.1: Target Group (dailytick-tg) showing Healthy status for registered instances.*

![Application Load Balancer](../screenshots/alb.png)
*Figure 5.2: Application Load Balancer (dailytick-alb) configured and Active.*

---

## PHASE 6: AUTO SCALING

### Steps:
1. Create Launch Template (`dailytick-lt`):
   * **AMI**: `dailytick-ami-v1` | **Instance Type**: `t3.small` | **Security Group**: `ec2-app-sg`
   * **Advanced details** → **User Data** (self-healing container startup on boot):
     ```bash
     #!/bin/bash
     systemctl enable --now docker
     docker start dailytick || docker run -d \
       --name dailytick \
       --restart unless-stopped \
       -p 80:3000 \
       -e DATABASE_URL='postgresql://postgres:DailyTick2026Secure!@dailytick-db.cxs20esu8ybh.ap-south-1.rds.amazonaws.com:5432/dailytick?sslmode=no-verify' \
       -e JWT_SECRET='daily-tick-super-secure-jwt-key-2026' \
       -e PORT=3000 \
       -e HOST=0.0.0.0 \
       dailytick-app
     ```
2. Create Auto Scaling Group (`dailytick-asg`):
   * **Launch Template**: `dailytick-lt` | **Subnets**: `public-subnet-1` & `public-subnet-2`
   * **Load balancing**: Attach to existing target group `dailytick-tg`
   * **Health checks**: Turn on Elastic Load Balancing health checks
   * **Group Size**: Minimum: `1` | Desired: `1` | Maximum: `3`
   * **Scaling Policy**: Target Tracking Scaling Policy (**Average CPU utilization at 70%**)

### Evidence:
![Auto Scaling Group](../screenshots/asg.png)
*Figure 6.1: Auto Scaling Group (dailytick-asg) active with Min=1, Desired=1, Max=3.*

---

## PHASE 7: MONITORING & STRESS TESTING

### Steps:
1. CloudWatch Alarm Configuration:
   * Go to **CloudWatch** → **Alarms** → **Create Alarm**
   * Metric: `EC2` → `By Auto Scaling Group` → `dailytick-asg` → `CPUUtilization`
   * Condition: Static threshold `> 70%` CPU
   * Notification: Create SNS topic `dailytick-alerts` with email endpoint
   * Confirm subscription in email inbox
2. CPU Stress Testing:
   * Generate CPU load to trigger auto-scaling:
     ```bash
     stress --cpu 2 --timeout 480s
     ```
   * Verify CPU hits 100% via `top`
   * Verify CloudWatch transitions to **IN ALARM** state and SNS sends alert email
   * Verify Auto Scaling Group automatically scales out to launch additional instance(s)

### Evidence:
![CPU Stress top command](../screenshots/instance-top-cmnd.png)
*Figure 7.1: EC2 terminal running top showing 100% CPU utilization under stress test.*

![CloudWatch Alarms](../screenshots/cloudwatch-alarms.png)
*Figure 7.2: CloudWatch Alarms showing target tracking and high CPU alarms.*

![SNS Alert Email](../screenshots/sns-alert-mail.png)
*Figure 7.3: Automated Amazon SNS alert notification received in email inbox.*

---

## PHASE 8: DOMAIN & ROUTE 53

### Steps:
1. Go to **Route 53** → **Hosted zones** → Select / Create hosted zone
2. Create Record:
   * **Record type**: `A - Routes traffic to an IPv4 address and some AWS resources`
   * **Alias**: Toggle to **YES**
   * **Route traffic to**: Alias to Application and Classic Load Balancer
   * **Region**: `ap-south-1` (Mumbai)
   * **Target**: `dailytick-alb`

### Evidence:
![Route 53 Alias Record](../screenshots/route-53-alias-record.png)
*Figure 8.1: Route 53 Alias A-Record mapped directly to Application Load Balancer.*

---

## FINAL TEST & LIVE VERIFICATION

### Steps:
1. Open live domain in web browser: `http://yourdomain.com` / `http://<ALB-DNS-NAME>`
2. **✔ Works**: Fastify web application loads seamlessly with dark productivity theme
3. **✔ Database Connected**: Real-time PostgreSQL CRUD & Eisenhower Matrix functional
4. **✔ Load Balanced**: Multi-AZ traffic distributed evenly via ALB across healthy instances
5. **✔ Scalable**: Auto Scaling automatically launches instances when CPU > 70%

### Evidence:
![Live Web Application via Domain](../screenshots/website-with-domain-name.png)
*Figure 9.1: Live DailyTick Eisenhower Matrix application accessible via domain name.*

---

## FINAL FLOW

```
User → Custom Domain (Route 53) → Application Load Balancer (ALB) → Auto Scaled EC2 Instances (Docker) → RDS PostgreSQL (Private Subnets) → Live Response
```

---

## FINAL OUTCOME

* **Built real enterprise AWS cloud infrastructure** following 3-Tier Zero-Trust security principles
* **Deployed scalable, containerized Node.js/Fastify/PostgreSQL application** with multi-stage Docker
* **Mastered complete cloud DevOps workflow** from VPC to Route 53, Auto Scaling, and CloudWatch alerting
