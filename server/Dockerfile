FROM node:20-slim

# Install Python 3 & pip for the scikit-learn demand forecasting model
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pip \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python ML dependencies in a virtualenv
COPY ml/requirements.txt ./ml/requirements.txt
RUN python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir -r ml/requirements.txt
ENV PATH="/opt/venv/bin:$PATH"

# Install Node dependencies
COPY package*.json ./
RUN npm install

# Copy server source
COPY . .

EXPOSE 5000
CMD ["npm", "start"]
