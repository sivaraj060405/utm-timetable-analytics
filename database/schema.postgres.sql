-- =====================================================================
-- Mobile Web-Based Timetable Viewing & Analytics System (HULK TEAM)
-- PostgreSQL schema: the 7 entities of SRS Table 2.2.
-- Used by Neon (production) and PGlite (local development).
-- Idempotent: every statement uses IF NOT EXISTS, so it is safe to run on
-- every cold start. "USER" is quoted because USER is reserved in PostgreSQL.
-- =====================================================================

CREATE TABLE IF NOT EXISTS "USER" (
    user_id             VARCHAR(20)  PRIMARY KEY,
    matric_or_staff_no  VARCHAR(20)  UNIQUE NOT NULL,
    password_hash       VARCHAR(255) NOT NULL,          -- local database auth mode only
    full_name           VARCHAR(100) NOT NULL,
    email               VARCHAR(100) NOT NULL,
    role                VARCHAR(10)  NOT NULL CHECK (role IN ('Student', 'Lecturer', 'Admin')),
    faculty_code        VARCHAR(5)   NOT NULL DEFAULT 'FC'
);

CREATE TABLE IF NOT EXISTS USER_SESSION (
    session_id          VARCHAR(40)  PRIMARY KEY,
    user_id             VARCHAR(20)  NOT NULL REFERENCES "USER"(user_id),
    auth_token          VARCHAR(255) NOT NULL,          -- HMAC-SHA256 of the bearer token, never the token itself
    login_timestamp     TIMESTAMP    NOT NULL,
    expiry_timestamp    TIMESTAMP    NOT NULL,
    session_status      VARCHAR(10)  NOT NULL CHECK (session_status IN ('Active', 'Expired'))
);

CREATE TABLE IF NOT EXISTS COURSE (
    course_code         VARCHAR(10)  PRIMARY KEY,
    course_name         VARCHAR(100) NOT NULL,
    credit_hours        INT          NOT NULL,
    faculty_code        VARCHAR(5)   NOT NULL DEFAULT 'FC'
);

CREATE TABLE IF NOT EXISTS COURSE_SECTION (
    section_id          VARCHAR(20)  PRIMARY KEY,
    course_code         VARCHAR(10)  NOT NULL REFERENCES COURSE(course_code),
    lecturer_id         VARCHAR(20)  NOT NULL REFERENCES "USER"(user_id),
    section_number      VARCHAR(5)   NOT NULL,
    academic_session    VARCHAR(10)  NOT NULL,
    semester            INT          NOT NULL,
    enrolled_count      INT          NOT NULL
);

CREATE TABLE IF NOT EXISTS STUDENT_ENROLLMENT (
    enrollment_id       VARCHAR(20)  PRIMARY KEY,
    student_id          VARCHAR(20)  NOT NULL REFERENCES "USER"(user_id),
    section_id          VARCHAR(20)  NOT NULL REFERENCES COURSE_SECTION(section_id),
    enrollment_status   VARCHAR(10)  NOT NULL CHECK (enrollment_status IN ('Registered', 'Dropped'))
);

CREATE TABLE IF NOT EXISTS ROOM (
    room_code           VARCHAR(15)  PRIMARY KEY,
    room_name           VARCHAR(60)  NOT NULL,
    building_block      VARCHAR(10)  NOT NULL,
    room_type           VARCHAR(20)  NOT NULL,
    capacity            INT          NOT NULL
);

CREATE TABLE IF NOT EXISTS TIMETABLE_SLOT (
    slot_id             VARCHAR(20)  PRIMARY KEY,
    section_id          VARCHAR(20)  NOT NULL REFERENCES COURSE_SECTION(section_id),
    room_code           VARCHAR(15)  NOT NULL REFERENCES ROOM(room_code),
    day_of_week         VARCHAR(3)   NOT NULL CHECK (day_of_week IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri')),
    start_time          TIME         NOT NULL,
    end_time            TIME         NOT NULL,
    duration_hours      DECIMAL(3,1) NOT NULL
);

-- Indexes for the query paths described in SRS Section 2.7.
CREATE INDEX IF NOT EXISTS idx_session_user        ON USER_SESSION (user_id);
CREATE INDEX IF NOT EXISTS idx_session_token       ON USER_SESSION (auth_token);
CREATE INDEX IF NOT EXISTS idx_section_course      ON COURSE_SECTION (course_code);
CREATE INDEX IF NOT EXISTS idx_section_lecturer    ON COURSE_SECTION (lecturer_id);
CREATE INDEX IF NOT EXISTS idx_section_term        ON COURSE_SECTION (academic_session, semester);
CREATE INDEX IF NOT EXISTS idx_enrolment_student   ON STUDENT_ENROLLMENT (student_id);
CREATE INDEX IF NOT EXISTS idx_enrolment_section   ON STUDENT_ENROLLMENT (section_id);
CREATE INDEX IF NOT EXISTS idx_slot_section        ON TIMETABLE_SLOT (section_id);
CREATE INDEX IF NOT EXISTS idx_slot_room_day       ON TIMETABLE_SLOT (room_code, day_of_week);

-- Cache of public UTM TTMS answers (DATA_SOURCE=ttms). Not part of the SRS ERD:
-- it only stores copies of TTMS data so pages stay fast and survive a TTMS outage.
CREATE TABLE IF NOT EXISTS TTMS_CACHE (
    cache_key   VARCHAR(400) PRIMARY KEY,
    body        TEXT         NOT NULL,
    fetched_ms  BIGINT       NOT NULL
);
