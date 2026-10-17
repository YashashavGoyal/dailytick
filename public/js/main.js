// API Base URL
const API_BASE_URL = window.location.origin;

// DOM Elements
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const getStartedBtn = document.getElementById('getStartedBtn');
const learnMoreBtn = document.getElementById('learnMoreBtn');
const loginModal = document.getElementById('loginModal');
const registerModal = document.getElementById('registerModal');
const modalCloses = document.querySelectorAll('.modal-close');
const switchToRegister = document.getElementById('switchToRegister');
const switchToLogin = document.getElementById('switchToLogin');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');

// Modal management
function showModal(modal) {
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
}

function hideModal(modal) {
    modal.classList.remove('show');
    document.body.style.overflow = 'auto';
}

// Event Listeners
loginBtn?.addEventListener('click', () => showModal(loginModal));
registerBtn?.addEventListener('click', () => showModal(registerModal));
getStartedBtn?.addEventListener('click', () => showModal(registerModal));
learnMoreBtn?.addEventListener('click', () => {
    alert('DailyTick helps you organize tasks using the Eisenhower Matrix. It categorizes tasks based on importance and urgency to boost your productivity!');
});

modalCloses.forEach(closeBtn => {
    closeBtn.addEventListener('click', () => {
        const modal = closeBtn.closest('.modal');
        hideModal(modal);
    });
});

// Close modal when clicking outside
window.addEventListener('click', (event) => {
    if (event.target.classList.contains('modal')) {
        hideModal(event.target);
    }
});

// Switch between login and register modals
switchToRegister?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(loginModal);
    showModal(registerModal);
});

switchToLogin?.addEventListener('click', (e) => {
    e.preventDefault();
    hideModal(registerModal);
    showModal(loginModal);
});

// Show notifications
function showNotification(message, type = 'success') {
    // Remove existing notifications
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
        existingNotification.remove();
    }

    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <div class="notification-content">
            <i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i>
            <span>${message}</span>
        </div>
        <button class="notification-close">&times;</button>
    `;

    // Add styles
    const style = document.createElement('style');
    style.textContent = `
        .notification {
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${type === 'success' ? '#00ff88' : '#ff4757'};
            color: #1a1a1a;
            padding: 15px 20px;
            border-radius: 10px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 15px;
            z-index: 1001;
            box-shadow: 0 5px 15px rgba(0, 0, 0, 0.2);
            animation: slideIn 0.3s ease;
            max-width: 400px;
        }
        
        @keyframes slideIn {
            from {
                transform: translateX(100%);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        
        .notification-content {
            display: flex;
            align-items: center;
            gap: 10px;
            flex: 1;
        }
        
        .notification-close {
            background: none;
            border: none;
            font-size: 1.5rem;
            cursor: pointer;
            color: rgba(0, 0, 0, 0.7);
            transition: color 0.3s;
        }
        
        .notification-close:hover {
            color: #1a1a1a;
        }
    `;

    document.head.appendChild(style);
    document.body.appendChild(notification);

    // Auto remove after 5 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        notification.style.animationFillMode = 'forwards';
        
        // Add slideOut animation
        const slideOutStyle = document.createElement('style');
        slideOutStyle.textContent = `
            @keyframes slideOut {
                from {
                    transform: translateX(0);
                    opacity: 1;
                }
                to {
                    transform: translateX(100%);
                    opacity: 0;
                }
            }
        `;
        document.head.appendChild(slideOutStyle);
        
        setTimeout(() => {
            notification.remove();
            style.remove();
            slideOutStyle.remove();
        }, 300);
    }, 5000);

    // Close button handler
    notification.querySelector('.notification-close').addEventListener('click', () => {
        notification.remove();
        style.remove();
    });
}

// API Functions
async function apiRequest(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const defaultOptions = {
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
    };

    const response = await fetch(url, { ...defaultOptions, ...options });
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || data.message || 'API request failed');
    }

    return data;
}

// Login form handler
loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const data = await apiRequest('/api/v2/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });

        showNotification('Login successful! Redirecting...', 'success');
        
        // Store token and user data
        localStorage.setItem('token', data.data.token);
        localStorage.setItem('user', JSON.stringify(data.data.user));
        
        // Redirect after short delay
        setTimeout(() => {
            window.location.href = '/dashboard';
        }, 1500);

    } catch (error) {
        showNotification(error.message || 'Login failed', 'error');
        console.error('Login error:', error);
    }
});

// Register form handler
registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('registerEmail').value;
    const username = document.getElementById('registerUsername').value;
    const firstName = document.getElementById('registerFirstName').value;
    const lastName = document.getElementById('registerLastName').value;
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirmPassword').value;

    // Password validation
    if (password.length < 6) {
        showNotification('Password must be at least 6 characters', 'error');
        return;
    }

    if (password !== confirmPassword) {
        showNotification('Passwords do not match', 'error');
        return;
    }

    try {
        const data = await apiRequest('/api/v2/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                email,
                username,
                firstName,
                lastName,
                password,
            }),
        });

        showNotification('Registration successful! Welcome to DailyTick!', 'success');
        
        // Store token and user data
        localStorage.setItem('token', data.data.token);
        localStorage.setItem('user', JSON.stringify(data.data.user));
        
        // Close modal
        hideModal(registerModal);
        
        // Show welcome message
        setTimeout(() => {
            alert(`Welcome ${data.data.user.username}! Your account has been created successfully.`);
        }, 500);

    } catch (error) {
        showNotification(error.message || 'Registration failed', 'error');
        console.error('Registration error:', error);
    }
});

// Check if user is already logged in
function checkAuthStatus() {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');

    if (token && user) {
        // User is logged in, update UI
        const userData = JSON.parse(user);
        const authButtons = document.querySelector('.auth-buttons');
        
        if (authButtons) {
            authButtons.innerHTML = `
                <div class="user-info">
                    <span>Welcome, ${userData.username}</span>
                    <button id="logoutBtn" class="btn btn-outline btn-small">Logout</button>
                </div>
            `;
            
            document.getElementById('logoutBtn')?.addEventListener('click', logout);
        }
    }
}

// Logout function
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.reload();
}

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    checkAuthStatus();
    
    // Add some interactive effects
    const matrixQuadrants = document.querySelectorAll('.matrix-quadrant');
    matrixQuadrants.forEach(quadrant => {
        quadrant.addEventListener('mouseenter', () => {
            quadrant.style.transform = 'scale(1.05)';
        });
        
        quadrant.addEventListener('mouseleave', () => {
            quadrant.style.transform = 'scale(1)';
        });
    });

    // Add keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const openModal = document.querySelector('.modal.show');
            if (openModal) {
                hideModal(openModal);
            }
        }
        
        // Ctrl/Cmd + L for login
        if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
            e.preventDefault();
            showModal(loginModal);
        }
    });
});

// Feature cards animation
const observerOptions = {
    threshold: 0.2,
    rootMargin: '0px 0px -100px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.style.opacity = '1';
            entry.target.style.transform = 'translateY(0)';
        }
    });
}, observerOptions);

document.querySelectorAll('.feature-card').forEach(card => {
    card.style.opacity = '0';
    card.style.transform = 'translateY(20px)';
    card.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    observer.observe(card);
});