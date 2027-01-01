# LabMonitor Student Agent — Dual-Mode Network Setup Guide (Local & LAN)

The **LabMonitor Student Agent** supports two deployment modes with **zero code changes or rebuilds**—just edit `config.ini` (or pass CLI overrides).

---

## Prerequisites

- **OS**: Windows 10/11 (also works on Linux/macOS for monitoring & file sync)
- **Python**: Python 3.8+ (uses standard library modules only)
- Each student laptop needs its own **unique `workstation_id`** (`PC-01`, `PC-02`, `PC-03`, ...) and its own existing **`workspace_root`**.

---

## Mode A: Same Laptop (Local Mode)

Both the Teacher Backend, React Dashboard, and Student Agent run on **one physical laptop**. Works offline with no Wi-Fi or internet required.

`config.ini`:
```ini
[SERVER]
mode = local
base_url = http://127.0.0.1:8080

[AGENT]
workstation_id = PC-01
heartbeat_interval_sec = 3
bay = Bay 304
agent_port = 9988
request_timeout_sec = 5
workspace_root = C:\Path\To\Your\StudentWorkspace
```

Start:
```powershell
python agent.py
```

---

## Mode B: Separate Physical Laptops (LAN Mode)

The Teacher Backend, React Dashboard, and PostgreSQL run on the **Teacher Laptop**. Each Student Agent runs on a **separate physical laptop** connected to the same Wi-Fi/LAN.

### Step 1: Start the Teacher Backend & read its LAN URL
When the Spring Boot backend starts, it prints a network status banner listing the actual detected LAN URL, for example:
```text
Primary LAN  : http://<TEACHER_LAN_IP>:8080  (wlan0 - Wi-Fi) [Local socket: LISTENING]
```
> **Note:** A local socket check only confirms the backend is listening on this laptop—it does not verify remote laptops can reach it through Windows Firewall or Wi-Fi isolation.

### Step 2: Configure Windows Firewall (do NOT disable the firewall!)
On the **Teacher Laptop** (PowerShell / CMD as Administrator):
```powershell
netsh advfirewall firewall add rule name="LabMonitor Backend (8080)" dir=in action=allow protocol=TCP localport=8080 profile=private,domain
```

On each **Student Laptop** (needed for Teacher → Student live file read/edit and screen preview):
```powershell
netsh advfirewall firewall add rule name="LabMonitor Student Agent (9988)" dir=in action=allow protocol=TCP localport=9988 profile=private,domain
```

### Step 3: Edit `config.ini` on each Student Laptop
Copy `config.lan.example.ini` to `config.ini` and set the **actual** Teacher LAN IP and a **unique** `workstation_id`:
```ini
[SERVER]
mode = lan
base_url = http://<TEACHER_LAN_IP>:8080

[AGENT]
workstation_id = PC-02
heartbeat_interval_sec = 3
bay = Bay 304
agent_port = 9988
request_timeout_sec = 5
workspace_root = C:\StudentWorkspace
```
> **Important:** Never use `127.0.0.1` or `localhost` in `lan` mode—the agent will reject it at startup because localhost on a student laptop points to the student laptop itself.

### Step 4: Verify connectivity from the Student Laptop
Before starting the agent, you can verify TCP connectivity directly from the student laptop:
```powershell
Test-NetConnection -ComputerName <TEACHER_LAN_IP> -Port 8080
curl.exe http://<TEACHER_LAN_IP>:8080/api/status
```

### Step 5: Start the Student Agent
```powershell
python agent.py
```

---

## Optional CLI Overrides

You can override any `config.ini` setting without editing the file:
```powershell
python agent.py --mode local --server http://127.0.0.1:8080 --pc-id PC-01
python agent.py --mode lan --server http://<TEACHER_LAN_IP>:8080 --pc-id PC-02 --workspace C:\StudentWorkspace
python agent.py --config config.lan.example.ini
python agent.py --mode local --pc-id PC-02 --agent-port 9989
```

---

## Troubleshooting Network Errors

| Diagnostic | Likely Cause & Fix |
|---|---|
| `Connection refused` | Teacher Backend is not running, or wrong port in `base_url`. |
| `Connection timed out` | Wrong Teacher IP, Windows Firewall blocking TCP `8080`, or Wi-Fi AP **client isolation** / **VLAN segmentation**. Try a phone hotspot or Private Wi-Fi profile. |
| `Network/host unreachable` | Laptops are on different subnets or Wi-Fi is disconnected. |
| `DNS resolution failure` | Typo in hostname/IP in `base_url`. Use the numeric IPv4 from the backend startup banner. |
| Teacher cannot read/save file | Student laptop firewall is blocking inbound TCP `9988`, or the student agent is offline. |
| `Invalid LAN URL` | `mode = lan` was combined with `127.0.0.1` or `localhost`. Use the teacher laptop's real LAN IPv4 or switch `mode = local`. |
