CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(100) NOT NULL,
  is_admin      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id           SERIAL PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  key          VARCHAR(10) UNIQUE NOT NULL,
  description  TEXT,
  owner_id     INT NOT NULL REFERENCES users(id),
  archived     BOOLEAN NOT NULL DEFAULT FALSE,
  task_counter INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE project_members (
  project_id INT REFERENCES projects(id) ON DELETE CASCADE,
  user_id    INT REFERENCES users(id),
  role       VARCHAR(10) NOT NULL DEFAULT 'member',
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE board_columns (
  id         SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name       VARCHAR(50) NOT NULL,
  position   INT NOT NULL,
  wip_limit  INT
);

CREATE TABLE tasks (
  id          SERIAL PRIMARY KEY,
  project_id  INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  number      INT NOT NULL,
  title       VARCHAR(200) NOT NULL,
  description TEXT,
  column_id   INT NOT NULL REFERENCES board_columns(id),
  position    INT NOT NULL,
  assignee_id INT REFERENCES users(id),
  priority    VARCHAR(10) NOT NULL DEFAULT 'mittel'
              CHECK (priority IN ('niedrig','mittel','hoch','kritisch')),
  due_date    DATE,
  created_by  INT NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, number)
);

CREATE TABLE subtasks (
  id       SERIAL PRIMARY KEY,
  task_id  INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title    VARCHAR(200) NOT NULL,
  done     BOOLEAN NOT NULL DEFAULT FALSE,
  position INT NOT NULL
);

CREATE TABLE labels (
  id         SERIAL PRIMARY KEY,
  project_id INT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name       VARCHAR(50) NOT NULL,
  color      VARCHAR(7) DEFAULT '#888888',
  UNIQUE (project_id, name)
);

CREATE TABLE task_labels (
  task_id  INT REFERENCES tasks(id) ON DELETE CASCADE,
  label_id INT REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

CREATE TABLE comments (
  id         SERIAL PRIMARY KEY,
  task_id    INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id  INT NOT NULL REFERENCES users(id),
  body       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE activities (
  id         SERIAL PRIMARY KEY,
  task_id    INT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id),
  type       VARCHAR(30) NOT NULL,
  field      VARCHAR(50),
  old_value  TEXT,
  new_value  TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id),
  task_id     INT REFERENCES tasks(id) ON DELETE CASCADE,
  type        VARCHAR(20) NOT NULL,
  message     TEXT NOT NULL,
  is_read     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  notify_date DATE
);

CREATE UNIQUE INDEX uq_due_notif
  ON notifications (user_id, task_id, type, notify_date)
  WHERE type IN ('due_soon','overdue');

CREATE INDEX idx_tasks_board     ON tasks (project_id, column_id, position);
CREATE INDEX idx_tasks_assignee  ON tasks (assignee_id);
CREATE INDEX idx_activities_task ON activities (task_id, created_at);