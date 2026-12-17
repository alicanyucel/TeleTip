# TeleTip on Kubernetes

These manifests deploy the Angular web app and .NET API. SQL Server, Redis, RabbitMQ, the TLS-enabled MQTT broker, and the TURN service are expected to be provided externally.

## Build images

Run these commands from the `TeleTip` project directory containing the API `Dockerfile`. Replace the image names with images available to your Kubernetes cluster, or load the local images into a local cluster.

Before building the web image, set `apiUrl` in `src/TeleTip.Angular/src/app/environments/environment.ts` to `/api` so browser requests reach the API through the same-origin Nginx proxy. The default `https://localhost:7139/api` points to the browser's own machine; `API_UPSTREAM` alone does not change it.

```powershell
docker build -t teletip-api:local -f Dockerfile .
docker build -t teletip-web:local -f src\TeleTip.Angular\Dockerfile src\TeleTip.Angular
```

For a remote cluster, push both images to a registry and update `image` in `api.yaml` and `web.yaml`.

## Configure

1. Edit `api-config.yaml` and set `Auth__TenantId` and `Mqtt__Host` to values for the target environment.
2. Create the namespace:

   ```powershell
   kubectl apply -f deploy\kubernetes\namespace.yaml
   ```

3. Create `teletip-api-secrets` in the `teletip` namespace using a cluster secret manager or `kubectl create secret generic`. Required keys:

   - `ConnectionStrings__SqlServer`
   - `ConnectionStrings__Redis`
   - `ConnectionStrings__RabbitMQ`
   - `Jwt__SecretKey` (at least 32 UTF-8 bytes), `Jwt__Issuer`, and `Jwt__Audience`
   - `SeedAdmin__Email` and a strong `SeedAdmin__Password` (used only when no user accounts exist yet)
   - `Mqtt__Password` (at least 32 characters)
   - `Turn__Urls__0` (a `turns:` URL), `Turn__SharedSecret` (at least 32 UTF-8 bytes), and `Turn__CredentialTtlMinutes` (1–60)

   Production startup requires secure MQTT and TURN configuration. Do not commit credentials to this repository. Kubernetes Secrets are base64-encoded by default; enable encryption at rest and restrict access with RBAC or use an external secret manager.

4. Confirm the cluster has a default `StorageClass`, or set `storageClassName` and an appropriate capacity in `api.yaml`. The PVC stores uploaded DICOM files; use storage with encryption at rest and backups appropriate for health data.

## Deploy and access

```powershell
kubectl apply -f deploy\kubernetes\
kubectl get pods,services,pvc -n teletip
kubectl port-forward -n teletip service/teletip-web 8080:80
```

Open `http://localhost:8080`. The web Service is internal-only by default. For external access, configure an Ingress or load balancer with TLS before exposing the application.

The API runs one replica and uses a `Recreate` update strategy because the current app applies database migrations during startup. The readiness probe includes SQL Server and Redis health checks. The DICOM PVC must remain bound when API pods are replaced.
