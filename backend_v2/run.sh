#!/bin/bash
# Quick start script for backend_v2

# Activate virtual environment
source venv/bin/activate

# Check if config/flask.env exists
if [ ! -f "config/flask.env" ]; then
    echo "⚠️  Warning: config/flask.env not found"
    echo "📝 Creating from .env.example..."
    mkdir -p config
    cp .env.example config/flask.env
    echo "✅ Created config/flask.env - Please update with your credentials"
    echo ""
fi

# Run the application
echo "🚀 Starting Employee App Backend V2 (Optimized)..."
echo "📊 Performance features enabled:"
echo "   - Keyset pagination for O(1) page navigation"
echo "   - Eager loading eliminates N+1 queries"
echo "   - Thread-safe caching (5-minute TTL)"
echo "   - Connection pooling (10 base + 5 overflow)"
echo ""
python app.py
