# StudyMate

StudyMate is a responsive full-stack student productivity application built with HTML, CSS, Bootstrap 5, JavaScript, Node.js, Express, MySQL, mysql2, Express Sessions, bcrypt, and Chart.js.

## Features

- Registration, login, logout, password changes, and protected routes
- Dashboard with live database statistics and Chart.js graphs
- Study timeline with overlap validation
- Tasks and assignments with filters
- Reminders and examination countdowns
- Academic marks and rule-based improvement suggestions
- BrainBoost practice exercises and saved attempts
- Daily goals and analytics
- Profile and notification preferences

## Local setup

1. Open this folder in Visual Studio Code.
2. Open MySQL Workbench and connect to your existing MySQL Server.
3. Open `database/studymate.sql`, execute the complete script, and verify that the `studymate` database exists.
4. Copy `.env.example` to `.env` if needed, then set `DB_USER` and `DB_PASSWORD` to your existing MySQL credentials.
5. Change `SESSION_SECRET` to a long random value.
6. In the VS Code terminal, run:

   ```bash
   npm install
   npm start
   ```

7. Open `http://localhost:5000`.
8. Create a student account, log in, and test the modules.

The server reports database connection success or failure at startup. It intentionally does not contain MySQL credentials.

## GitHub deployment

- Initialize Git and push the project to GitHub.
- Never commit `.env`.
- Create a cloud MySQL database and import `database/studymate.sql`.
- Deploy this Node.js project on Render or Railway.
- Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `SESSION_SECRET`, and `NODE_ENV=production`.
- Set `PORT` if required by the host; the application reads it from the environment.
- Test registration and login using the generated public URL.
