# SquareShift Employee Management System

A comprehensive workforce management platform built with React, Flask, and PostgreSQL. Features employee directory, profiles, project management, skills tracking, certificate management, and secure authentication with Google OAuth integration.

## Tech Stack

### Frontend
- **Framework**: React 18 with Vite
- **Routing**: React Router DOM v6
- **Styling**: Tailwind CSS
- **Authentication**: Google OAuth (@react-oauth/google)
- **Data Processing**: PapaParse (CSV), XLSX (Excel)
- **Charts**: Recharts
- **HTTP Client**: Axios

### Backend
- **Framework**: Flask 3.0.0
- **Database ORM**: SQLAlchemy 2.0+
- **Authentication**: Flask-JWT-Extended, Google OAuth
- **API**: RESTful with CORS support
- **Server**: Gunicorn (production)
- **Data Processing**: Pandas, OpenPyXL

### Database
- **Database**: PostgreSQL
- **ORM**: SQLAlchemy 2.0+
- **Cloud Support**: Cloud SQL Python Connector for GCP deployment

---

## Prerequisites

- **Node.js** (version 16 or higher)
- **Python** (version 3.8 or higher)
- **pip** (Python package manager)
- **npm** (Node package manager)
- **PostgreSQL** (version 12 or higher)

---

## Installation & Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd Employee_App/development
```

### 2. Frontend Setup

Navigate to the frontend directory and install dependencies:

```bash
cd frontend
npm install
```

**Frontend Configuration:**
The frontend is pre-configured to connect to the backend at `http://localhost:8080`. If you need to change this, update the API base URL in the source files.

**Running the Frontend:**

```bash
# Development mode (with hot reload)
npm run dev

# The application will run at http://localhost:5173
```


### 3. Backend Setup

Navigate to the backend directory:

```bash
cd ../backend
```

**Create a Virtual Environment:**

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# Linux/Mac
python3 -m venv venv
source venv/bin/activate
```

**Install Dependencies:**

```bash
pip install -r requirements.txt
```

**Environment Configuration:**

The backend uses environment variables defined in `config/flask.env`. Key configurations include:

- `FLASK_ENV`: Set to `development` or `production`
- `PORT`: Backend server port (default: 8080)
- `JWT_SECRET_KEY`: Secret key for JWT tokens
- `FRONTEND_ORIGINS`: Allowed CORS origins
- `GOOGLE_CLIENT_ID`: Google OAuth client ID
- `ALLOWED_DOMAIN`: Email domain for authentication (e.g., @squareshift.co)

**Note:** Update `JWT_SECRET_KEY` and other sensitive values for production deployment.

**Running the Backend:**

```bash
# Make sure you're in the backend directory with venv activated
python app.py

# The API will run at http://localhost:8080
```

### 4. Database Setup

**PostgreSQL Configuration:**

The application uses Cloud SQL PostgreSQL with the following setup:

- **Cloud SQL Instance**: `employee-management-db`
- **Development Database**: `postgres`
- **Production Database**: `employee-prod-db`

**Configure Database Connection:**

Update the database configuration in `backend/config/flask.env` based on your environment:

**For Development:**
```env
FLASK_ENV=development
DB_USER=postgres
DB_PASSWORD=your_dev_password
DB_NAME=postgres
DB_DRIVER=postgresql
INSTANCE_CONNECTION_NAME=your-project:region:employee-management-db
```

**For Production:**
```env
FLASK_ENV=production
DB_USER=postgres
DB_PASSWORD=your_prod_password
DB_NAME=employee-prod-db
DB_DRIVER=postgresql
INSTANCE_CONNECTION_NAME=your-project:region:employee-management-db
```

---

## Running the Complete Application

1. **Start the Backend** (Terminal 1):
   ```bash
   cd backend
   venv\Scripts\activate  # Windows
   # source venv/bin/activate  # Linux/Mac
   python app.py
   ```

2. **Start the Frontend** (Terminal 2):
   ```bash
   cd frontend
   npm run dev
   ```

3. **Access the Application:**
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:8080`
   - API Health Check: `http://localhost:8080/api/health`

---

## Project Structure

```
development/
├── frontend/                  # React application
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── context/          # React Context providers (Auth, Theme)
│   │   ├── pages/            # Page components (Dashboard, Projects, etc.)
│   │   ├── utils/            # Utility functions
│   │   └── styles/           # Global CSS styles
│   ├── package.json
│   └── vite.config.js
│
├── backend/                   # Flask application
│   ├── config/               # Configuration files
│   │   ├── config.py         # App configuration
│   │   └── flask.env         # Environment variables
│   ├── database/             # Database models and scripts
│   │   ├── models.py         # SQLAlchemy models
│   │   ├── init_db.py        # Database initialization
│   │   └── migration_scripts/ # Database migrations
│   ├── routes/               # API route blueprints
│   │   ├── auth_routes.py    # Authentication endpoints
│   │   ├── employee_routes.py # Employee management
│   │   ├── project_routes.py  # Project management
│   │   ├── skill_routes.py    # Skills management
│   │   └── ...               # Other route modules
│   ├── middlewares/          # Custom middleware
│   │   ├── cors_middleware.py
│   │   ├── error_handlers.py
│   │   └── permission_middleware.py
│   ├── utils/                # Utility functions
│   ├── app.py                # Main Flask application
│   └── requirements.txt      # Python dependencies
│
├── tests/                     # Testing suite
├── permissions/              # RBAC documentation
├── Release_Guides/           # Deployment documentation
└── README.md                 # This file
```
