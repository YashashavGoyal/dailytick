# DailyTick — Eisenhower Matrix Todo Platform

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-4.29-black?logo=fastify)](https://fastify.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?logo=docker)](https://www.docker.com/)
[![AWS](https://img.shields.io/badge/AWS-ap--south--1-FF9900?logo=amazon-aws)](https://aws.amazon.com/)
[![Route 53](https://img.shields.io/badge/Route%2053-DNS%20Routing-8C4FFF?logo=amazon-route53)](https://aws.amazon.com/route53/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**DailyTick** is a high-performance productivity and task management platform built with **Fastify**, **TypeScript**, and **PostgreSQL** (Drizzle ORM). It structures everyday workflows using the **Eisenhower Matrix** (Urgent vs. Important) and includes real-time efficiency metrics, print formatting, and an energetic dark UI.

DailyTick is architected for enterprise cloud deployment on **Amazon Web Services (AWS)** across multiple Availability Zones with automated load balancing and auto-scaling.

---

## 🚀 Key Features

* **Eisenhower Matrix Task Prioritization**:
  * **Q1 (Do First)**: Urgent & Important
  * **Q2 (Schedule)**: Not Urgent & Important
  * **Q3 (Delegate)**: Urgent & Not Important
  * **Q4 (Eliminate)**: Not Urgent & Not Important
* **Urgent & Deadlines Hub**: Automatically surfaces impending deadlines and high-priority tasks.
* **Efficiency Analytics**: Live tracking of task completion rates, average completion duration, and overdue statistics.
* **Smart Print Engine**: Clean, printable exports in either **Simple Checklist** or **2x2 Eisenhower Matrix** formats.
* **Production-Grade Auth**: Secure password hashing with `bcryptjs`, JWT token verification, and strict Zod request validation.
* **Responsive, Low-Clutter UI**: Served directly by Fastify with zero external client-side frameworks for lightning-fast loads.

---

## 🏛️ Cloud Architecture (AWS Mumbai `ap-south-1`)

```mermaid
flowchart TD
    subgraph Internet["🌐 Public Internet"]
        Users["Users / Clients"]
    end

    subgraph AWSCloud["AWS Region (ap-south-1)"]
        R53["Amazon Route 53\nHosted Zone & Alias A-Record"]

        subgraph VPC["VPC (10.0.0.0/16)"]
            IGW["Internet Gateway"]

            subgraph PublicSubnets["Public Subnets (Web Tier)"]
                ALB["Application Load Balancer (Port 80)\nAcross ap-south-1a & ap-south-1b"]
            end

            subgraph AppTier["Private / App Tier"]
                ASG["Auto Scaling Group (Min: 1, Max: 3)\nTarget CPU: 70%"]
                EC2["EC2 (Ubuntu 24.04 / t3.small)\nDocker Container (Port 3000)"]
            end

            subgraph DatabaseTier["Database Tier (Private Subnets)"]
                RDS[("AWS RDS PostgreSQL 16\nPort 5432 (SSL Enforced)")]
            end

            subgraph Observability["Monitoring"]
                CW["CloudWatch CPU Alarm > 70%"]
                SNS["SNS Email Alerts"]
            end
        end
    end

    Users -->|DNS Resolution| R53
    R53 -.->|Alias Routing| ALB
    Users -->|HTTP :80| IGW --> ALB
    ALB -->|Forward / Health Check /health| EC2
    ASG -->|Manages| EC2
    EC2 -->|PostgreSQL :5432 + SSL| RDS
    ASG -.->|Metrics| CW -->|Trigger| SNS -->|Email| Users
```

> 📖 **Full Cloud Deployment Guide & Proofs**: See [docs/deploy.md](docs/deploy.md) for the complete phase-by-phase AWS deployment documentation with live architecture screenshots and step-by-step verification proofs.

---

## 🛠️ Tech Stack

* **DNS & Domain Routing**: [Amazon Route 53](https://aws.amazon.com/route53/) (Hosted Zone with Alias A-Record mapped to ALB)
* **Backend Framework**: [Fastify v4](https://fastify.dev/) (Native JSON logger, high throughput)
* **Language**: [TypeScript](https://www.typescriptlang.org/) with ES Modules (`NodeNext`)
* **ORM & Database**: [Drizzle ORM](https://orm.drizzle.team/) + [PostgreSQL 16](https://www.postgresql.org/)
* **Input Validation**: [Zod](https://zod.dev/) in controller layer
* **Authentication**: JWT (`jsonwebtoken`) + `bcryptjs`
* **Static Assets & Views**: `@fastify/static` serving vanilla HTML/CSS/JS
* **Containerization**: Multi-stage [Docker](Dockerfile) (`node:20-alpine`)

---

## 📁 Project Structure

```
to-do/
├── Dockerfile                   # Multi-stage production build (node:20-alpine)
├── .dockerignore                # Excludes secrets, node_modules, and dist
├── drizzle.config.ts            # Drizzle ORM migration configuration
├── db/                          # Database layer (outside src)
│   ├── index.ts                 # PostgreSQL connection pool & health check
│   ├── schema.ts                # Drizzle schema (users & tasks tables)
│   └── migration/               # Version-controlled SQL migrations
├── src/
│   ├── index.ts                 # Fastify server startup & graceful shutdown
│   ├── config/env.ts            # Strict Zod environment variable parsing
│   ├── routes/                  # Route definitions (/api/v2/auth, /api/v2/tasks)
│   ├── controllers/             # Zod input validation & HTTP handling
│   ├── services/                # Business logic & Eisenhower calculations
│   ├── repositories/            # Pure database access queries
│   ├── middleware/              # JWT authentication guards
│   ├── types/                   # TypeScript interfaces inferred from schema
│   ├── validations/             # Reusable Zod input schemas
│   └── utils/                   # Password hashing and token utilities
├── public/                      # Static CSS and vanilla JavaScript
└── views/                       # Frontend HTML templates (index.html)
```

---

## ⚡ Getting Started (Local Development)

### 1. Prerequisites
* Node.js $\ge$ 20.x
* PostgreSQL running locally or in Docker

### 2. Installation
```bash
git clone https://github.com/your-username/dailytick.git
cd dailytick
npm install
```

### 3. Environment Setup
Create a `.env` file from the example:
```bash
cp .env.example .env
```
Update `.env` with your configuration:
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/dailytick"
JWT_SECRET="your-super-secure-32-character-jwt-key"
PORT=3000
NODE_ENV="development"
```

### 4. Database Migrations
Apply migrations to create database tables:
```bash
npm run db:migrate
```

### 5. Run the Application
```bash
# Development mode with hot-reload:
npm run dev

# Production build and start:
npm run build
npm start
```
Open **`http://localhost:3000`** in your browser.

---

## 🐳 Docker Container Deployment

### Build the Image
```bash
docker build -t dailytick-app .
```

### Run Container
```bash
docker run -d \
  --name dailytick \
  --restart unless-stopped \
  -p 3000:3000 \
  --env-file .env \
  dailytick-app
```

Check application health:
```bash
curl http://localhost:3000/health
```

---

## 📡 REST API Reference (`/api/v2`)

### Health Check
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Server status and live database connectivity check |

### Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v2/auth/register` | None | Register a new user |
| `POST` | `/api/v2/auth/login` | None | Login user & receive JWT token |
| `GET` | `/api/v2/auth/me` | Bearer | Get current authenticated user details |

### Tasks
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/v2/tasks` | Bearer | List tasks (supports `status`, `search`, `priority`) |
| `POST` | `/api/v2/tasks` | Bearer | Create a task (`isImportant`, `isUrgent`, etc.) |
| `GET` | `/api/v2/tasks/:id` | Bearer | Get specific task details |
| `PUT` | `/api/v2/tasks/:id` | Bearer | Update task status, quadrant, or details |
| `DELETE` | `/api/v2/tasks/:id` | Bearer | Remove task |
| `GET` | `/api/v2/tasks/urgent` | Bearer | Fetch urgent & approaching deadline tasks |
| `GET` | `/api/v2/tasks/matrix` | Bearer | Fetch tasks grouped into 4 Eisenhower quadrants |
| `GET` | `/api/v2/tasks/efficiency` | Bearer | Fetch live completion rate & metrics |
| `GET` | `/api/v2/tasks/print` | Bearer | Fetch formatted tasks for print view |

---

## 📄 License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.