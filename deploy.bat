#!/bin/bash

# Employee App Cloud Run Deployment Script
# Usage: ./deploy.sh [PROJECT_ID] [REGION]

# Default values
PROJECT_ID=${1:-"your-project-id"}
REGION=${2:-"us-central1"}
SERVICE_NAME="employee-app"
IMAGE_NAME="gcr.io/$PROJECT_ID/$SERVICE_NAME"

echo "🚀 Deploying Employee App to Google Cloud Run"
echo "Project ID: $PROJECT_ID"
echo "Region: $REGION"
echo "Service Name: $SERVICE_NAME"
echo "Image: $IMAGE_NAME"

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo "❌ gcloud CLI is not installed. Please install it first."
    exit 1
fi

# Check if user is authenticated
if ! gcloud auth list --filter=status:ACTIVE --format="value(account)" | grep -q .; then
    echo "❌ Not authenticated with gcloud. Please run 'gcloud auth login' first."
    exit 1
fi

# Set the project
echo "📋 Setting project to $PROJECT_ID..."
gcloud config set project $PROJECT_ID

# Enable required APIs with error handling
echo "🔧 Checking required APIs..."
echo "Checking Cloud Build API..."
if ! gcloud services enable cloudbuild.googleapis.com 2>/dev/null; then
    echo "⚠️  Could not enable Cloud Build API - it may already be enabled or you lack permissions"
fi

echo "Checking Cloud Run API..."
if ! gcloud services enable run.googleapis.com 2>/dev/null; then
    echo "⚠️  Could not enable Cloud Run API - it may already be enabled or you lack permissions"
fi

echo "Checking Container Registry API..."
if ! gcloud services enable containerregistry.googleapis.com 2>/dev/null; then
    echo "⚠️  Could not enable Container Registry API - it may already be enabled or you lack permissions"
fi

echo "✅ API check completed - continuing with deployment..."
echo

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install it first."
    exit 1
fi

# Build and push the Docker image
echo "🏗️  Building Docker image..."
if ! docker build -t $IMAGE_NAME .; then
    echo "❌ Docker build failed. Please check your Docker installation and Dockerfile."
    exit 1
fi

echo "📤 Pushing image to Container Registry..."
if ! docker push $IMAGE_NAME; then
    echo "❌ Docker push failed. Please check your authentication."
    echo "💡 Try running: gcloud auth configure-docker"
    exit 1
fi

# Deploy to Cloud Run
echo "🚀 Deploying to Cloud Run..."
if ! gcloud run deploy $SERVICE_NAME \
    --image $IMAGE_NAME \
    --region $REGION \
    --platform managed \
    --allow-unauthenticated \
    --port 8080 \
    --memory 1Gi \
    --cpu 1 \
    --min-instances 0 \
    --max-instances 10 \
    --concurrency 80 \
    --timeout 300 \
    --set-env-vars "FLASK_ENV=production,PORT=8080" \
    --quiet; then
    echo "❌ Cloud Run deployment failed."
    exit 1
fi

# Get the service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format "value(status.url)")

echo
echo "✅ Deployment completed successfully!"
echo "🌐 Service URL: $SERVICE_URL"
echo "📊 Health Check: $SERVICE_URL/health"
echo
echo "📝 Next steps:"
echo "1. Update your environment variables in Cloud Run console"
echo "2. Configure your domain and SSL certificate"
echo "3. Set up monitoring and logging"
echo
echo "🔧 To update environment variables:"
echo "gcloud run services update $SERVICE_NAME --region $REGION --set-env-vars KEY=VALUE"