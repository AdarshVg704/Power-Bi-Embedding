-- Create users table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(100) NOT NULL  -- In production, ensure this is properly hashed
);

-- Create workspaces table
CREATE TABLE workspaces (
    id VARCHAR(36) PRIMARY KEY,  -- 36 characters for UUID string
    name VARCHAR(100) NOT NULL
);

-- Create reports table
CREATE TABLE reports (
    id VARCHAR(36) PRIMARY KEY,  -- 36 characters for UUID string
    name VARCHAR(100) NOT NULL,
    workspace_id VARCHAR(36) REFERENCES workspaces(id) ON DELETE CASCADE
);

-- Create user_workspaces junction table for many-to-many relationship
CREATE TABLE user_workspaces (
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    workspace_id VARCHAR(36) REFERENCES workspaces(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, workspace_id)
);

-- Create user_reports junction table for many-to-many relationship
CREATE TABLE user_reports (
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    report_id VARCHAR(36) REFERENCES reports(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, report_id)
);

-- Insert sample data
INSERT INTO users (username, password) VALUES
    ('aanand', '123'),
    ('gaudi', '123');

-- Insert workspaces
INSERT INTO workspaces (id, name) VALUES
    ('d3573eeb-a051-4cf8-bcaa-e1db036fbfab', 'Workspace 1'),
    ('7903c809-522d-4c05-9deb-b7561c29232b', 'Workspace 2'),
    ('e03b118f-3141-4a2d-9c18-e9063526f861', 'Workspace 3');

-- Insert reports
INSERT INTO reports (id, workspace_id, name) VALUES
    ('a741a2a1-f27c-4042-93e2-1222f6628d5c', 'd3573eeb-a051-4cf8-bcaa-e1db036fbfab', 'Report 1'),
    ('f8dbadb9-ba18-4126-aa4d-2e392d27a008', 'd3573eeb-a051-4cf8-bcaa-e1db036fbfab', 'Report 2'),
    ('183a0d83-567f-4705-acd7-43888a4cd24b', '7903c809-522d-4c05-9deb-b7561c29232b', 'Report 3'),
    ('c64f0c9d-b6e2-411b-bddf-031f687d019b', '7903c809-522d-4c05-9deb-b7561c29232b', 'Report 4'),
    ('14733881-2607-40f0-bef9-2ca3708c0004', 'e03b118f-3141-4a2d-9c18-e9063526f861', 'Report 5');

-- Set up user workspace access
INSERT INTO user_workspaces (user_id, workspace_id) 
SELECT u.id, w.id 
FROM users u, workspaces w 
WHERE u.username = 'aanand' 
AND w.id IN ('d3573eeb-a051-4cf8-bcaa-e1db036fbfab', '7903c809-522d-4c05-9deb-b7561c29232b');

INSERT INTO user_workspaces (user_id, workspace_id)
SELECT u.id, w.id 
FROM users u, workspaces w 
WHERE u.username = 'gaudi' 
AND w.id IN ('d3573eeb-a051-4cf8-bcaa-e1db036fbfab', 'e03b118f-3141-4a2d-9c18-e9063526f861');

-- Set up user report access
INSERT INTO user_reports (user_id, report_id)
SELECT u.id, r.id
FROM users u, reports r
WHERE u.username = 'aanand'
AND r.id IN (
    'a741a2a1-f27c-4042-93e2-1222f6628d5c',
    'f8dbadb9-ba18-4126-aa4d-2e392d27a008',
    '183a0d83-567f-4705-acd7-43888a4cd24b',
    'c64f0c9d-b6e2-411b-bddf-031f687d019b'
);

INSERT INTO user_reports (user_id, report_id)
SELECT u.id, r.id
FROM users u, reports r
WHERE u.username = 'gaudi'
AND r.id IN (
    'a741a2a1-f27c-4042-93e2-1222f6628d5c',
    '14733881-2607-40f0-bef9-2ca3708c0004'
);

-- Create report_filters table
CREATE TABLE report_filters (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    report_id VARCHAR(36) REFERENCES reports(id) ON DELETE CASCADE,
    table_name VARCHAR(100) NOT NULL,
    column_name VARCHAR(100) NOT NULL,
    filter_type VARCHAR(50) NOT NULL,
    filter_values TEXT[] NOT NULL,
    UNIQUE(user_id, report_id, table_name, column_name)
);

-- Insert sample filter for a user
INSERT INTO report_filters (user_id, report_id, table_name, column_name, filter_type, filter_values)
SELECT 
    u.id,
    'a741a2a1-f27c-4042-93e2-1222f6628d5c',
    'JOB_ANALYTICS_REPORT_VIEW',
    'REGION',
    'In',
    ARRAY['EAST', 'NRS', 'EAST CENTRAL']
FROM users u
WHERE u.username = 'aanand';