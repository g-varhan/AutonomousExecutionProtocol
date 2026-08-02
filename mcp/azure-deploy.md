# Deploying AEP Hosted MCP Server & TAP Registry to Azure

This document provides a comprehensive, step-by-step guide for hosting the **AEP MCP Server & TAP Registry** on **Microsoft Azure** using **Azure Container Apps** (recommended) or **Azure App Service**.

---

## 1. Architecture Overview

```
                          ┌─────────────────────────────────────┐
                          │         Azure Container Apps        │
                          │                                     │
  [Remote MCP Agent] ───► │  /sse (MCP SSE Transport)           │
                          │  /message (MCP JSON-RPC POST)       │
                          │                                     │
  [AEP CLI Client]   ───► │  /api/aep/search?q=...              │
                          │  /api/aep/:id/:version              │
                          │  /api/aep/publish  [Bearer Token]   │
                          │  /api/aep/feedback                  │
                          └───────────────────┬─────────────────┘
                                              │
                                              ▼
                             ┌──────────────────────────────────┐
                             │    Azure Files Persistent Vol    │
                             │   /data/index.json               │
                             │   /data/recipes/:id/:version.aep │
                             └──────────────────────────────────┘
```

The server runs as a dual-mode Node.js container:
- **HTTP / SSE Mode**: Exposes the standard MCP SSE stream on `/sse` and JSON-RPC POST on `/message` for MCP-compatible AI agents.
- **REST API Mode**: Exposes canonical TAP (Task Agent Protocol) endpoints (`/.well-known/aep-registry.json`, `/api/aep/*`) for recipe search, verification, publishing, and reputation feedback.

---

## 2. Prerequisites

1. **Azure CLI (`az`)**: Installed and logged in (`az login`).
2. **Docker**: Installed and running locally.
3. **Azure Subscription**: With permissions to create Resource Groups, Azure Container Registries (ACR), and Azure Container Apps (ACA).

---

## 3. Step-by-Step Deployment (Azure Container Apps)

### Step 1: Set Environment Variables

```bash
# Define your deployment naming conventions
export RESOURCE_GROUP="rg-aep-registry-prod"
export LOCATION="eastus"
export ACR_NAME="acraepregistry$(date +%s)" # must be globally unique alphanumeric
export APP_NAME="aep-registry"
export API_KEY="my-secret-aep-token-12345"  # Secret token for authentication
```

### Step 2: Create Azure Resource Group

```bash
az group create \
  --name $RESOURCE_GROUP \
  --location $LOCATION
```

### Step 3: Create Azure Container Registry (ACR) & Log In

```bash
# Create ACR instance
az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic \
  --admin-enabled true

# Log in to ACR with Docker
az acr login --name $ACR_NAME

# Get ACR Login Server URL
export ACR_SERVER=$(az acr show --name $ACR_NAME --resource-group $RESOURCE_GROUP --query loginServer --output tsv)
echo "ACR Login Server: $ACR_SERVER"
```

### Step 4: Build & Push the Multi-Stage Docker Image

```bash
# Build Docker image from repository root
docker build -t aep-mcp:latest .

# Tag image for Azure Container Registry
docker tag aep-mcp:latest $ACR_SERVER/aep-mcp:latest

# Push image to ACR
docker push $ACR_SERVER/aep-mcp:latest
```

### Step 5: Create Azure Container Apps Environment

```bash
az containerapp env create \
  --name "${APP_NAME}-env" \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION
```

### Step 6: Deploy to Azure Container Apps

```bash
# Get ACR credentials for Container Apps deployment
export ACR_USER=$(az acr credential show --name $ACR_NAME --query username --output tsv)
export ACR_PASS=$(az acr credential show --name $ACR_NAME --query passwords[0].value --output tsv)

# Deploy Container App with HTTPS ingress and environment variables
az containerapp create \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --environment "${APP_NAME}-env" \
  --image "$ACR_SERVER/aep-mcp:latest" \
  --registry-server $ACR_SERVER \
  --registry-username $ACR_USER \
  --registry-password $ACR_PASS \
  --target-port 3000 \
  --ingress 'external' \
  --min-replicas 1 \
  --max-replicas 5 \
  --env-vars "PORT=3000" "AEP_API_KEY=$API_KEY" "AEP_DATA_DIR=/data"

# Retrieve the assigned HTTPS FQDN URL
export REGISTRY_URL="https://$(az containerapp show --name $APP_NAME --resource-group $RESOURCE_GROUP --query properties.configuration.ingress.fqdn --output tsv)"
echo "✅ Deployed successfully! Server URL: $REGISTRY_URL"
```

---

## 4. Verification & Testing

### Test 1: Check Discovery Manifest (`/.well-known/aep-registry.json`)
```bash
curl -s "$REGISTRY_URL/.well-known/aep-registry.json" | jq .
```
**Expected Output:**
```json
{
  "aep_registry_version": "0.1.0",
  "name": "AEP/TAP Recipe Registry",
  "description": "Standard Task Agent Protocol recipe library for agentic execution workflows.",
  "capabilities": {
    "search": true,
    "publish": true,
    "install": true,
    "feedback": true,
    "mcp_sse": "/sse"
  }
}
```

### Test 2: Search Registry via AEP CLI
```bash
aep search "review pull request" --registry "$REGISTRY_URL"
```

### Test 3: Publish a Recipe to Azure Server
```bash
aep publish .aep/library/pr-reviewer@1.0.0.aep --registry "$REGISTRY_URL" --token "$API_KEY"
```

### Test 4: Install Recipe from Azure Server
```bash
aep install pr-reviewer@1.0.0 --registry "$REGISTRY_URL"
```
The CLI will automatically verify the **SHA-256 Checksum (`X-AEP-Checksum`)** returned by Azure before saving to `.aep/library/`.

---

## 5. Connecting MCP AI Agents (Claude Desktop, VS Code, etc.)

To configure any MCP-compatible agent to use your Azure-hosted TAP registry server:

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "aep-azure": {
      "url": "https://<your-app>.azurecontainerapps.io/sse",
      "transport": "sse"
    }
  }
}
```

The agent will immediately gain access to:
- `aep_search_remote`: Query your Azure TAP registry for reusable recipes.
- `aep_install_remote`: Download and verify verified recipes.
- `aep_publish_remote`: Publish newly minted recipes back to your Azure server.
- `aep_report_feedback`: Report success/failure execution metrics to improve recipe reputation scores.

---

## 6. Updating & Redeploying

When you release a new version of the AEP server:

```bash
# Rebuild and push updated image
docker build -t aep-mcp:latest .
docker tag aep-mcp:latest $ACR_SERVER/aep-mcp:latest
docker push $ACR_SERVER/aep-mcp:latest

# Trigger a container update in Container Apps
az containerapp update \
  --name $APP_NAME \
  --resource-group $RESOURCE_GROUP \
  --image "$ACR_SERVER/aep-mcp:latest"
```
