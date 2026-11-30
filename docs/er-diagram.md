# Database ER Diagram — Reel Hook Research Tool

> Schema defined in [`db/migrations/001_initial_schema.sql`](../db/migrations/001_initial_schema.sql).
> **Compliance rule:** Raw video files are never stored — only derived text, hook labels, permalinks, and optional Meta insights metrics.

```mermaid
erDiagram
    users ||--o{ workspaces : "owns"
    workspaces ||--o{ reels : "contains"
    reels ||--o{ hooks : "has"
    reels ||--o| own_account_metrics : "measures"

    users {
        uuid id PK
        text email UK
        text name
        timestamptz created_at
        timestamptz updated_at
    }

    workspaces {
        uuid id PK
        uuid owner_user_id FK
        text name
        text slug UK
        text primary_language
        text region
        timestamptz created_at
        timestamptz updated_at
    }

    reels {
        uuid id PK
        uuid workspace_id FK
        text source_type "upload | permalink | own_account | discovery"
        text permalink "nullable"
        text author_handle "nullable"
        text caption
        timestamptz posted_at "nullable"
        jsonb metrics
        timestamptz created_at
    }

    hooks {
        uuid id PK
        uuid reel_id FK
        text transcript
        text on_screen_text
        text first_frame_description
        text hook_type
        text language
        double_precision confidence "0 to 1, nullable"
        text prompt_version
        timestamptz created_at
    }

    own_account_metrics {
        uuid id PK
        uuid reel_id FK
        integer views "nullable"
        integer reach "nullable"
        double_precision avg_watch_time "nullable"
        double_precision skip_rate "nullable"
        timestamptz fetched_at
    }
```
