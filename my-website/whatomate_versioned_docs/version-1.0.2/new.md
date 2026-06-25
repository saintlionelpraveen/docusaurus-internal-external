# Install Whatomate (Docker)

Deploy Whatomate on your server using Docker in under 5 minutes.

## Deploy

Run the following commands on your server:

```bash
# 1. Clone the repository
git clone https://github.com/watomate/watomate.git && cd watomate

# 2. Copy the environment template
cp .env.example .env

# 3. Edit your environment variables
nano .env          # Fill in your keys (see Configuration section)

# 4. Build and start all containers
docker-compose up -d --build

# 5. Verify everything is running
docker-compose ps  # Confirm all containers show status: Up
```

## Verifying the Deployment

After running `docker-compose ps`, you should see output like:

```
NAME                STATUS          PORTS
watomate-app        Up (healthy)    0.0.0.0:3000->3000/tcp
watomate-db         Up (healthy)    5432/tcp
watomate-redis      Up (healthy)    6379/tcp
```

:::tip[All containers should show `Up`]
If any container shows `Restarting` or `Exit`, check the logs with:
```bash
docker-compose logs -f <container-name>
```
:::

## Useful Docker Commands

| Command | Description |
|---------|-------------|
| `docker-compose up -d` | Start all services in background |
| `docker-compose down` | Stop all services |
| `docker-compose restart` | Restart all services |
| `docker-compose logs -f` | Follow live logs |
| `docker-compose pull && docker-compose up -d` | Update to latest version |

---

:::tip[Next Step]
Containers are running! Now head to **[Configuration](./configuration)** to set up your environment variables and webhooks.
:::