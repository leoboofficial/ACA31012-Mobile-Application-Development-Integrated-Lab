# Beginner Guide: Supabase + Oracle Cloud Kubernetes (OKE)

This guide walks you from **zero experience** to running **MobileLabPro** on:
- **GitHub Pages** (your React frontend — free)
- **Oracle Cloud OKE** (your Node.js Java/Kotlin runner + DB API in Docker/Kubernetes — free tier)
- **Supabase** (your PostgreSQL database, replacing Google Sheets — free tier)

---

## Part 1: Set Up Supabase (Database) — ~10 Minutes

1. **Create an account & project**
   - Go to [supabase.com](https://supabase.com) and sign in with GitHub.
   - Click **New project**.
   - Choose a name (e.g., `mobilelabpro`), set a strong database password (save it somewhere safe), pick the region closest to India/your college (e.g., **Mumbai / ap-south-1** or **Singapore / ap-southeast-1**), and click **Create new project**.

2. **Create all 11 tables automatically**
   - In the left menu, click **SQL Editor** → **New query**.
   - Open `supabase/schema.sql` from this repository, copy the entire file, paste it into the SQL Editor, and click **Run**.
   - Click **Table Editor** on the left — you should now see all 11 tables:
     `exercises`, `faculty`, `students`, `login_audit`, `submissions`, `violations`, `evaluations`, `drafts`, `coordinator_auth`, `exam_config`, `rubric_templates`.

3. **Copy your 2 secret values**
   - Go to **Data API** (for the URL) and **Settings → API Keys** (for the key).
   - Copy and save:
     - **`SUPABASE_URL`**: Copy the **API URL**, and **remove `/rest/v1/`** at the end (e.g., use `https://xxxxxxxx.supabase.co`, **not** `https://xxxxxxxx.supabase.co/rest/v1/`).
     - **`SUPABASE_SERVICE_ROLE_KEY`**: Copy the **Secret key** (`sb_secret_...` — or `service_role` under Legacy API keys if shown). **Do NOT** use the **Publishable key** (`sb_publishable_...`).
   - **Important:** Never put the Secret key in GitHub Pages (`VITE_*`) or commit it to Git! It goes **only** inside Kubernetes Secrets.

4. **Move your existing Google Sheet data (optional)**
   - Open each tab in Google Sheets (`Faculty`, `Students`, `Exercises`, etc.) → **File → Download → Comma Separated Values (.csv)**.
   - In Supabase **Table Editor**, select the matching table → **Insert → Import data from CSV**.
   - Match columns (e.g., `Email` → `email`, `RegNo` → `reg_no`, `Exercise ID` → `exercise_id`) and import.
   - *Tip:* Start by importing `faculty`, `students`, and `exercises` first; your old `submissions` / `evaluations` can be imported whenever you want.

---

## Part 2: Build Your Docker Image Automatically (No Local Docker Needed!)

Your repo already includes `.github/workflows/build-runner-image.yml`.

1. Push your latest code to GitHub `main`.
2. In GitHub, open the **Actions** tab and wait for **Build & Push Runner Docker Image (ARM64 + AMD64)** to turn green (~5–10 minutes on the first run because it builds both ARM64 for Oracle Ampere and AMD64).
3. Make the image public so Oracle Kubernetes can pull it without extra passwords:
   - Go to your GitHub profile → **Packages** → click **`mobilelabpro-runner`**.
   - Click **Package settings** → scroll to **Danger Zone** → **Change visibility** → **Public**.
4. Copy the image URL:
   ```text
   ghcr.io/<your-github-username-lowercase>/mobilelabpro-runner:latest
   ```
5. Paste that exact URL into `image:` in **`k8s/deployment.yaml`** and commit/push.

---

## Part 3: Create an Oracle Cloud (OKE) Free Tier Cluster — ~15 Minutes

1. **Sign up at [cloud.oracle.com](https://cloud.oracle.com)**
   - Pick a **Home Region** near you (e.g., *India South (Hyderabad)*, *India West (Mumbai)*, or *Singapore*).
   - **Tip to avoid losing your server during semester vacation:** Upgrade to **Pay-As-You-Go (PAYG)** inside Billing → Upgrade. You will **NOT be charged** as long as you stay inside Always Free limits (`<= 4` Ampere OCPUs / `24 GB` RAM, `<= 200 GB` storage, `1` x `10 Mbps` Load Balancer), and **PAYG accounts are exempt from Oracle's 7-day idle reclamation rule**. Set a **$1 Budget Alert** under Billing → Budgets for extra peace of mind.

2. **Create the Kubernetes cluster with Quick Create**
   - Open the Oracle menu (☰) → **Developer Services** → **Kubernetes Clusters (OKE)**.
   - Click **Create cluster** → choose **Quick create** → **Submit**.
   - Use these settings:
     - **Name:** `mobilelabpro-cluster`
     - **Cluster type:** **Basic cluster** (Control plane is **free**)
     - **Kubernetes API endpoint:** Public endpoint
     - **Worker node visibility:** Private or Public workers
     - **Shape:** `VM.Standard.A1.Flex` (Ampere ARM64 — Always Free!)
     - **OCPUs / Memory per node:** **2 OCPUs, 12 GB RAM** (for 1 node) or **2 nodes × 1 OCPU, 6 GB RAM** (stays inside pure Always Free 2 OCPU / 12 GB; if you upgraded to PAYG, you can use **2 nodes × 2 OCPU, 12 GB** = 4 OCPU / 24 GB total free).
     - **Number of nodes:** `1` or `2`
     - **Boot volume:** Leave default (~47–50 GB per node, well under 200 GB free total).
   - Click **Create cluster** and wait ~7–10 minutes until it shows **Active**.

   *(If you get "Out of host capacity", reduce shape to **1 OCPU / 6 GB RAM** or try creating the node pool in a different Availability Domain `AD-2` / `AD-3`.)*

3. **Connect using OCI Cloud Shell (No tools to install on your laptop!)**
   - Click the **`>_` Cloud Shell** icon at the top-right of the Oracle Cloud Console.
   - Inside your cluster page, click **Access Cluster** → copy the `oci ce cluster create-kubeconfig ...` command and paste it into Cloud Shell.
   - Test connection:
     ```bash
     kubectl get nodes
     ```
     You should see your worker node(s) in **`Ready`** state.

---

## Part 4: Free Domain + Automatic HTTPS (TLS)

Because GitHub Pages runs on `https://`, browsers block plain `http://` requests.

1. **Install NGINX Ingress Controller (creates your 1 free 10 Mbps OCI Load Balancer)**
   In Cloud Shell, run:
   ```bash
   helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
   helm repo update
   helm install ingress-nginx ingress-nginx/ingress-nginx \
     --namespace ingress-nginx --create-namespace \
     --set controller.service.annotations."oci\.oraclecloud\.com/load-balancer-type"="lb" \
     --set controller.service.annotations."service\.beta\.kubernetes\.io/oci-load-balancer-shape"="flexible" \
     --set controller.service.annotations."service\.beta\.kubernetes\.io/oci-load-balancer-shape-flex-min"="10" \
     --set controller.service.annotations."service\.beta\.kubernetes\.io/oci-load-balancer-shape-flex-max"="10"
   ```
   Wait ~2 minutes, then get your public IP:
   ```bash
   kubectl -n ingress-nginx get svc ingress-nginx-controller
   ```
   Copy the **`EXTERNAL-IP`** (for example `129.154.xx.xx`).

2. **Get a free domain at [duckdns.org](https://www.duckdns.org)**
   - Sign in with Google/GitHub.
   - Add a subdomain (e.g., `mobilelab-runner`) → becomes `mobilelab-runner.duckdns.org`.
   - Paste your OCI `EXTERNAL-IP` into the IP box and click **update ip**.

3. **Install cert-manager (free automatic Let's Encrypt HTTPS certificates)**
   ```bash
   helm repo add jetstack https://charts.jetstack.io
   helm repo update
   helm install cert-manager jetstack/cert-manager \
     --namespace cert-manager --create-namespace \
     --set crds.enabled=true
   ```

---

## Part 5: Deploy MobileLabPro to OKE

In Cloud Shell, clone your GitHub repo:
```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
```

1. **Create the namespace & secret** (replace the placeholder values with your real ones):
   ```bash
   kubectl apply -f k8s/namespace.yaml

   kubectl -n mobilelabpro create secret generic mobilelabpro-secrets \
     --from-literal=API_SECRET="YOUR_MATCHING_VITE_API_SECRET" \
     --from-literal=SUPABASE_URL="https://YOUR_PROJECT.supabase.co" \
     --from-literal=SUPABASE_SERVICE_ROLE_KEY="YOUR_SUPABASE_SERVICE_ROLE_KEY"
   ```

2. **Update your email in `k8s/cluster-issuer.example.yaml` and domain in `k8s/ingress.yaml`**, then apply all manifests:
   ```bash
   kubectl apply -f k8s/cluster-issuer.example.yaml
   kubectl apply -f k8s/deployment.yaml
   kubectl apply -f k8s/service.yaml
   kubectl apply -f k8s/hpa.yaml
   kubectl apply -f k8s/ingress.yaml
   ```

3. **Check that everything is running:**
   ```bash
   kubectl -n mobilelabpro get pods
   kubectl -n mobilelabpro get certificate
   ```
   Wait 1–2 minutes until all 4 pods show **`1/1 Running`** and the certificate shows **`READY: True`**.

4. **Test your live backend URL in a browser:**
   Open `https://mobilelab-runner.duckdns.org/` — you should see JSON with:
   ```json
   "javacEnabled": true,
   "kotlinEnabled": true,
   "supabaseEnabled": true
   ```

---

## Part 6: Connect Your GitHub Pages Frontend

1. Go to your GitHub Repo → **Settings → Secrets and variables → Actions → Variables**.
2. Set these variables:
   - `VITE_RENDER_SERVICE_URL` = `https://mobilelab-runner.duckdns.org` *(no trailing slash)*
   - `VITE_DB_PROVIDER` = `supabase`
   - `VITE_API_SECRET` = *(same secret you put in `mobilelabpro-secrets`)*
3. Push any commit to `main` (or click **Actions → Deploy to GitHub Pages → Run workflow**).

That's it! Both **code execution** (`/execute`) and **database** (`/api/db`) now run on your **OKE cluster + Supabase** with zero cold-start delays.

---

## Quick Troubleshooting

| Symptom | Quick Fix |
| :--- | :--- |
| Pod shows `ImagePullBackOff` | Make sure `ghcr.io/<owner>/mobilelabpro-runner` is set to **Public** and `<owner>` is **lowercase** in `k8s/deployment.yaml`. |
| Certificate stays `READY: False` | Confirm DuckDNS points to the exact `EXTERNAL-IP` of `ingress-nginx-controller` and OCI VCN Security List allows inbound TCP ports `80` and `443`. |
| `"supabaseEnabled": false` | Double-check `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `mobilelabpro-secrets`, then run `kubectl -n mobilelabpro rollout restart deployment/mobilelabpro-runner`. |
| Frontend says `Unauthorized: Invalid API key` | Ensure `VITE_API_SECRET` in GitHub Actions Variables exactly matches `API_SECRET` in `mobilelabpro-secrets`, then re-run the GitHub Pages workflow. |
| Updating Java/Kotlin runner code later | Push changes to `main` → GitHub Actions rebuilds the image → run `kubectl -n mobilelabpro rollout restart deployment/mobilelabpro-runner` in Cloud Shell. |
