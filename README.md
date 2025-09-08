# SquareShift Employee Management System

A comprehensive workforce management platform built with React and Vite. Features employee directory, profiles, management tools, bulk import/export, and secure authentication.

## Tech Stack

- **Frontend**: React 18, Vite, React Router DOM
- **Styling**: Tailwind CSS
- **Data Processing**: PapaParse (CSV), XLSX (Excel)

## Prerequisites

- Node.js (version 16 or higher)
- npm

## Installation & Setup

1. Clone the repository and navigate to the project:
   ```bash
   git clone <repository-url>
   cd Employee_App/development/frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

## Running the Project

### Development
```bash
npm run dev
```
Application runs at `http://localhost:5173`

### Production Build
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

### Linting
```bash
npm run lint
```

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

## Project Structure

```
development/
├── frontend/          # React application
│   ├── src/
│   │   ├── components/  # Reusable components
│   │   ├── context/     # React Context providers
│   │   ├── pages/       # Page components
│   │   └── styles/      # CSS files
│   └── package.json
├── backend/           # Backend (to be implemented)
└── database/          # Database files
```


