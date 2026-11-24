# IndianLocalStore

Hyper-local marketplace that connects neighbourhood shoppers with nearby shops.

| Folder             | What it is                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| `backend/`         | Django 5.2 + Django REST Framework API                                     |
| `web/`             | React 19 + React Router 8 (single-page mode) app for customers and sellers |
| `mobile/`          | Expo app for sellers (not started yet)                                     |
| `packages/shared/` | Design tokens, order statuses, formatting helpers shared by web and mobile |

## Prerequisites

- Node.js 24 or newer
- Python 3.12
- Git

## Run the web app

```powershell
npm install
npm run tokens        # regenerates the Material 3 colour tokens from the brand seed
npm run dev:web       # http://localhost:5173
```

Useful checks:

```powershell
npm run typecheck
npm test
npm run build --workspace web
```

## Run the backend

```powershell
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
python manage.py migrate
python manage.py createcachetable
python manage.py createsuperuser      # optional, for /admin/
python manage.py runserver            # http://localhost:8000
```

Locally, emails (such as sign-up codes) are printed in the terminal running the server. The API docs
are at `http://localhost:8000/api/docs/`.

Backend checks:

```powershell
pytest                    # tests
ruff check .              # lint
ruff format --check .     # formatting
```

## Design system

The UI follows Material 3. Colour roles are generated from one seed colour in
`packages/shared/scripts/build-tokens.ts`; change the seed there, run `npm run tokens`, and commit
the regenerated files (`web/app/styles/tokens.css` and `packages/shared/tokens/tokens.json`).
