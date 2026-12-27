-- Runs once, when the local or test database is created (docker-entrypoint-initdb.d).
-- The password comes from the environment, never from this file.
\getenv read_password GROUNDY_READ_PASSWORD
create role groundy_read login password :'read_password';
