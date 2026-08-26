FROM python:3.11-slim

WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements if we had them, otherwise install directly
# Since we don't have a requirements.txt, we will generate one or just run pip install
RUN pip install --no-cache-dir \
    fastapi==0.110.0 \
    uvicorn==0.27.1 \
    sqlalchemy==2.0.28 \
    asyncpg==0.29.0 \
    aiosqlite==0.20.0 \
    pydantic==2.6.3 \
    pydantic-settings==2.2.1 \
    python-jose==3.3.0 \
    passlib==1.7.4 \
    bcrypt==4.0.1 \
    python-multipart==0.0.9 \
    pandas==2.2.1 \
    openpyxl==3.1.2 \
    ortools==9.9.3963 \
    python-dotenv==1.0.1 \
    aiofiles==23.2.1

# Copy source code
COPY . /app/

# Expose port
EXPOSE 8000

# Set Python path
ENV PYTHONPATH=/app

# Start the application
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
