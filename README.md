# 🎓 Campus Portal — Student Management System

A full-stack student management app with a **FastAPI + PostgreSQL** REST API and a hand-built **HTML, CSS and JavaScript** frontend (no frameworks). Add, search, filter and grade students, and see the whole class on a live dashboard.

![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)

## 🚀 Live Demo

| | Link |
|---|---|
| **Web app** | https://campusportal-fastpi-postgresql-docker-2.onrender.com/ |
| **Campus tour** | https://campusportal-fastpi-postgresql-docker-2.onrender.com/campus.html |
| **API docs (Swagger UI)** | https://campusportal-fastpi-postgresql-docker.onrender.com/docs |

> The demo is hosted on Render. If the first request is slow, give the server a moment to wake up.

![Campus Portal home page](docs/screenshots/01-home.png)

## ✨ Features

- **Animated home page:** student cards assemble into grade columns as you scroll.
- **Dashboard:** average marks, total students, pass rate against a goal, top scorer, a course × grade heatmap and a top-five leaderboard.
- **Student roster:** card and table views, course filter, sorting by marks, age or name, and pagination.
- **Add, view, edit and delete:** with a live ID-card preview and **undo** after deleting.
- **Quick find:** press `Ctrl` + `K` (`⌘` + `K` on Mac) to search by name, ID or email.
- **Settings:** three accent palettes, a pass-rate goal and a reduce-motion switch, saved in the browser.
- **Validation:** checked in the browser and again by the API with Pydantic.
- **Responsive:** layouts for desktop, tablet and phone.
- **Campus tour:** a scroll-driven story page about a day on campus.

## 📸 Screenshots

*Taken from a local run with fictional sample data.*

### Home: the class grouped by grade

![Students arranged in grade columns](docs/screenshots/02-home-grades.png)

### Dashboard

![Dashboard with statistics, heatmap and leaderboard](docs/screenshots/03-dashboard.png)

### Student roster

| Card view | Table view |
|---|---|
| ![Roster as cards](docs/screenshots/04-students-cards.png) | ![Roster as a table](docs/screenshots/05-students-table.png) |

### Add student and quick find

| Add student | Quick find |
|---|---|
| ![Add student panel with live preview](docs/screenshots/06-add-student.png) | ![Quick find search box](docs/screenshots/07-quick-find.png) |

### Settings and campus tour

| Settings | Campus tour |
|---|---|
| ![Settings page](docs/screenshots/08-settings.png) | ![Campus tour page](docs/screenshots/09-campus-tour.png) |

### API documentation

![Swagger UI listing the API routes](docs/screenshots/10-api-docs.png)

### Mobile

<p>
  <img src="docs/screenshots/11-mobile-dashboard.png" alt="Dashboard on a phone" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/12-mobile-students.png" alt="Student roster on a phone" width="260">
</p>

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Python, FastAPI, Uvicorn |
| Data validation | Pydantic |
| ORM and database | SQLAlchemy, psycopg 3, PostgreSQL |
| Containers | Docker, Docker Compose |
| Hosting | Render |

## 🏗️ Architecture

```mermaid
flowchart LR
    U[Browser] --> F["Frontend (static/)<br>Render"]
    F -- "REST / JSON" --> A["FastAPI<br>Render"]
    A -- SQLAlchemy --> D[(PostgreSQL)]
```

## ⚙️ Getting Started

```bash
git clone https://github.com/ganeshhshah-jpg/campusportal-fastpi-postgresql-docker.git
cd campusportal-fastpi-postgresql-docker
```

**Before you start:** the frontend is set to call the live API. To use your local API instead, change this line in `static/app.js`:

```js
const API_BASE_URL = '';
```

Change it back before you deploy.

### Option 1: Docker Compose (recommended)

Requires [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
docker compose up --build
```

| Service | Address |
|---|---|
| Web app | http://localhost:8000/portal/ |
| API docs | http://localhost:8000/docs |
| PostgreSQL | `localhost:15432` (database `studentdb`, user and password `postgres`) |

Stop it with `docker compose down`. Your data is kept in a Docker volume.

### Option 2: Run without Docker

Requires Python 3.12 or newer and a running PostgreSQL server.

```bash
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file in the project root, using your own database password:

```env
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/studentdb
```

Create the `studentdb` database, then start the server:

```bash
uvicorn main:app --reload
```

The student table is created automatically on first start.

## 📡 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/students` | List students with filtering, sorting and pagination |
| `GET` | `/student/{student_id}` | Get one student |
| `POST` | `/CreateStudent` | Add a student |
| `PUT` | `/UpdateStudent/{student_id}` | Update only the fields you send |
| `DELETE` | `/DeleteStudent/{student_id}` | Delete a student |

### Query parameters for `GET /students`

| Parameter | Default | Description |
|---|---|---|
| `course` | none | Filter by course (not case-sensitive) |
| `sort_by` | ID order | `marks`, `age` or `name` |
| `order` | `asc` | `asc` or `desc` |
| `page` | `1` | Page number |
| `limit` | `2` | Students per page (1–100) |

```bash
curl "http://localhost:8000/students?course=python&sort_by=marks&order=desc&limit=5"
```

### Example: add a student

```bash
curl -X POST http://localhost:8000/CreateStudent \
  -H "Content-Type: application/json" \
  -d '{"id":"S001","name":"aarav sharma","age":21,"course":"Python","marks":94,"email":"aarav.sharma@example.com"}'
```

Response (`201 Created`):

```json
{
  "id": "S001",
  "name": "Aarav Sharma",
  "age": 21,
  "course": "Python",
  "marks": 94,
  "email": "aarav.sharma@example.com",
  "grade": "A+"
}
```

### Validation rules

| Field | Rule |
|---|---|
| `id` | Required and unique |
| `name` | 2–50 characters, letters and spaces only (saved in Title Case) |
| `age` | 1–99 |
| `course` | Up to 50 characters |
| `marks` | 0–100 |
| `email` | Valid and unique |

### Grading scale

| Marks | 90–100 | 80–89 | 70–79 | 60–69 | 0–59 |
|---|---|---|---|---|---|
| **Grade** | A+ | A | B | C | F |

## 📁 Project Structure

```
.
├── main.py              # FastAPI app: models, schemas and routes
├── playground.py        # SQLAlchemy practice script
├── requirements.txt     # Python dependencies
├── Dockerfile           # API container image
├── docker-compose.yml   # API + PostgreSQL
├── docker_guide.txt     # Step-by-step Docker notes
├── docs/screenshots/    # Images used in this README
└── static/              # Frontend
    ├── index.html       # Portal: home, dashboard, students, settings
    ├── app.js
    ├── styles.css
    ├── campus.html      # Campus tour
    ├── campus.js
    ├── campus.css
    └── assets/          # Photos
```

## ☁️ Deploying Your Own Copy

1. Create a PostgreSQL database.
2. Deploy the API as a web service from the `Dockerfile` (it listens on port 8000), and set the `DATABASE_URL` environment variable.
3. Set `API_BASE_URL` in `static/app.js` to your API address.
4. Add your frontend address to `origins` in `main.py` (CORS).
5. Deploy the `static/` folder as a static site.

## ⚠️ Limitations

This is a learning and demonstration project. The API has **no authentication**, so anyone with its address can add, edit or delete records. Please use sample data only.

## 👤 Author

**Ganesh Shah**

- GitHub: [@ganeshhshah-jpg](https://github.com/ganeshhshah-jpg)
- LinkedIn: [Ganesh Shah](https://www.linkedin.com/in/ganesh-shah-195774296/)
- Email: ganeshhshah@gmail.com


---

⭐ If you find this project useful, consider giving it a star.