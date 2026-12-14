-- =====================================================================
-- PostgreSQL seed data: UTM Faculty of Computing, 2026/2027 Semester 1 and 2.
-- SAMPLE DATA for local development and evaluation. People, sections,
-- times and enrolments are invented; they are not live TTMS records.
-- Passwords (see README.md): Student@2026, Lecturer@2026, Admin@2026.
-- Hashes are scrypt; create new ones with database/scripts/hash-password.mjs
--
-- Built-in demonstration scenarios:
--   A24CS0001  gaps between classes, busiest day tie (Tue & Thu),
--              one Dropped enrolment (SECR2213) that must not appear
--   A24CS0002  2-hour clash on Wednesday 10:00-12:00 (SECV3104 vs SECV2223)
--   STF1001    clean teaching schedule across three sections
--   STF1002    overlapping teaching slots on Monday 14:00-15:00
--   Faculty    BK2 double-booked on Wednesday 15:00-16:00
--              UXLAB has no slots in any semester  -> "Schedule unknown"
--              CGML has slots only in Semester 2   -> unknown in Semester 1
-- =====================================================================

-- Idempotent: ON CONFLICT DO NOTHING lets it run more than once safely.
BEGIN;

INSERT INTO "USER" (user_id, matric_or_staff_no, password_hash, full_name, email, role, faculty_code) VALUES
    ('STU001', 'A24CS0001', 'scrypt$16384$8$1$OglciwDQxeTEGoYs9kJ8ig==$iYkuulhbEbjPRNqUPCS8wjF5uofp8stse9un/Re3IWM=', 'Nur Aina Sofea binti Rahman', 'aina.sofea@graduate.utm.my', 'Student', 'FC'),
    ('STU002', 'A24CS0002', 'scrypt$16384$8$1$IIKLyaQtmusvmR6QNYiGnA==$tV7K2av7i3MKvizg/hzGrJgufUl7pO2xWTA8PNhYwIU=', 'Muhammad Haziq bin Azlan', 'haziq.azlan@graduate.utm.my', 'Student', 'FC'),
    ('STU003', 'A24CS0003', 'scrypt$16384$8$1$44vwbh6YZueUCjFmCWz2Fw==$TazS1WS14SK0ONA2H+Fs3vgJW0hTtJmkH8XVZ4XDtSg=', 'Tan Jia Xin', 'tan.jiaxin@graduate.utm.my', 'Student', 'FC'),
    ('LEC001', 'STF1001', 'scrypt$16384$8$1$d2z+Uy1mg8iTVzJqCoc9QA==$+S9lbQzLsGz2JH0ppbqEm4rmx2XVwv0ZCP+oVMNVPkA=', 'Dr. Nur Aisyah binti Ahmad', 'nuraisyah@utm.my', 'Lecturer', 'FC'),
    ('LEC002', 'STF1002', 'scrypt$16384$8$1$Y6MOPbB0KNAIQ+AnTAj+rQ==$nj4a5s02v7YbsZ0Tb55eBV7INGjzaMARkd9Gpwl/fHI=', 'Dr. Amir Hakim bin Yusof', 'amirhakim@utm.my', 'Lecturer', 'FC'),
    ('LEC003', 'STF1003', 'scrypt$16384$8$1$T1H/48+RaRap7D1BvttNzw==$+grd2n2dj/yc/c58N/UftQ9UiBrGjgILyHc2I9/6rOw=', 'Dr. Siti Hajar binti Kamal', 'sitihajar@utm.my', 'Lecturer', 'FC'),
    ('LEC004', 'STF1004', 'scrypt$16384$8$1$i5qq/MgkWIyl+JQlp5mmPw==$ltwkQWoGHvLN/xjixFjLxIE3OsjMWOEEmfht20ZsZpo=', 'Dr. Lim Wei Jie', 'limweijie@utm.my', 'Lecturer', 'FC'),
    ('LEC005', 'STF1005', 'scrypt$16384$8$1$3eujvEskoy+GAOCCXgKW1g==$lHuLbT1LH8gIkE/e+0nujNThvUXi4rFEUnVjOFLHM9A=', 'Dr. Farah Nadia binti Ismail', 'farahnadia@utm.my', 'Lecturer', 'FC'),
    ('ADM001', 'ADM1001', 'scrypt$16384$8$1$ReSYLzErlYYFu3HhH5mroA==$7CdeLtUbWgp2oAdtzAKxh7V1XlaQRSntew/nzzD4d18=', 'Puan Rohana binti Salleh', 'rohana.salleh@utm.my', 'Admin', 'FC'),
    ('ADM002', 'ADM1002', 'scrypt$16384$8$1$WqYPLstIxh4YtEJX0LqsVw==$41GnyS+FKljGbIYA0zTpPDwl/9zQ06sPD4m6XAE2KPA=', 'Encik Kamarul Ariffin bin Musa', 'kamarul.ariffin@utm.my', 'Admin', 'FC'),
    ('ADM003', 'ADM1003', 'scrypt$16384$8$1$P5a+3wjdoTTEv+wgHrqb+A==$SAs8tzkOQ4XPVkhnZkaVz+O5B4SNnvR7ZDx/WXIZJNs=', 'Cik Nadia Syahirah binti Omar', 'nadia.syahirah@utm.my', 'Admin', 'FC')
ON CONFLICT DO NOTHING;

INSERT INTO COURSE (course_code, course_name, credit_hours, faculty_code) VALUES
    ('SECV3104', 'Application Development', 4, 'FC'),
    ('SECR2043', 'Operating Systems', 3, 'FC'),
    ('SECJ2203', 'Software Engineering', 3, 'FC'),
    ('SECI2143', 'Probability & Statistical Data Analysis', 3, 'FC'),
    ('SECV2113', 'Human Computer Interaction', 3, 'FC'),
    ('SECD2523', 'Database', 3, 'FC'),
    ('SECJ2013', 'Data Structure and Algorithm', 3, 'FC'),
    ('SECR2213', 'Network Communications', 3, 'FC'),
    ('SECV2223', 'Web Programming', 3, 'FC')
ON CONFLICT DO NOTHING;

INSERT INTO ROOM (room_code, room_name, building_block, room_type, capacity) VALUES
    ('BK1', 'Bilik Kuliah 1', 'N28', 'Lecture Room', 168),
    ('BK2', 'Bilik Kuliah 2', 'N28', 'Lecture Room', 120),
    ('BK3', 'Bilik Kuliah 3', 'N28', 'Lecture Room', 120),
    ('BK5', 'Bilik Kuliah 5', 'N28', 'Lecture Room', 80),
    ('DAL', 'Data Analytics Laboratory', 'N28', 'Lab', 40),
    ('MPK1', 'Makmal Pengajaran Komputer 1', 'N28A', 'Lab', 40),
    ('MPK2', 'Makmal Pengajaran Komputer 2', 'N28A', 'Lab', 40),
    ('CGML', 'Computer Graphics & Multimedia Lab', 'N28A', 'Lab', 30),
    ('BT1', 'Bilik Tutorial 1', 'N28A', 'Tutorial Room', 40),
    ('UXLAB', 'UX Laboratory', 'N28A', 'Lab', 30)
ON CONFLICT DO NOTHING;

INSERT INTO COURSE_SECTION (section_id, course_code, lecturer_id, section_number, academic_session, semester, enrolled_count) VALUES
    ('SECR2043-261-01', 'SECR2043', 'LEC001', '01', '2026/2027', 1, 45),
    ('SECR2043-261-02', 'SECR2043', 'LEC001', '02', '2026/2027', 1, 38),
    ('SECV3104-261-01', 'SECV3104', 'LEC001', '01', '2026/2027', 1, 52),
    ('SECJ2203-261-01', 'SECJ2203', 'LEC002', '01', '2026/2027', 1, 60),
    ('SECJ2203-261-02', 'SECJ2203', 'LEC002', '02', '2026/2027', 1, 42),
    ('SECJ2013-261-01', 'SECJ2013', 'LEC002', '01', '2026/2027', 1, 55),
    ('SECD2523-261-01', 'SECD2523', 'LEC003', '01', '2026/2027', 1, 48),
    ('SECV2223-261-01', 'SECV2223', 'LEC003', '01', '2026/2027', 1, 36),
    ('SECV2113-261-01', 'SECV2113', 'LEC004', '01', '2026/2027', 1, 50),
    ('SECI2143-261-01', 'SECI2143', 'LEC004', '01', '2026/2027', 1, 62),
    ('SECI2143-261-02', 'SECI2143', 'LEC004', '02', '2026/2027', 1, 40),
    ('SECR2213-261-01', 'SECR2213', 'LEC005', '01', '2026/2027', 1, 44),
    ('SECR2213-262-02', 'SECR2213', 'LEC005', '02', '2026/2027', 2, 50),
    ('SECJ2203-262-03', 'SECJ2203', 'LEC002', '03', '2026/2027', 2, 52),
    ('SECV2223-262-02', 'SECV2223', 'LEC003', '02', '2026/2027', 2, 40),
    ('SECD2523-262-02', 'SECD2523', 'LEC003', '02', '2026/2027', 2, 46),
    ('SECV3104-262-02', 'SECV3104', 'LEC001', '02', '2026/2027', 2, 48),
    ('SECI2143-262-03', 'SECI2143', 'LEC004', '03', '2026/2027', 2, 58),
    ('SECV2113-262-02', 'SECV2113', 'LEC004', '02', '2026/2027', 2, 35)
ON CONFLICT DO NOTHING;

INSERT INTO STUDENT_ENROLLMENT (enrollment_id, student_id, section_id, enrollment_status) VALUES
    ('EN-0001', 'STU001', 'SECR2043-261-01', 'Registered'),
    ('EN-0002', 'STU001', 'SECJ2203-261-01', 'Registered'),
    ('EN-0003', 'STU001', 'SECD2523-261-01', 'Registered'),
    ('EN-0004', 'STU001', 'SECV2113-261-01', 'Registered'),
    ('EN-0005', 'STU001', 'SECV3104-261-01', 'Registered'),
    ('EN-0006', 'STU001', 'SECI2143-261-01', 'Registered'),
    ('EN-0007', 'STU001', 'SECJ2013-261-01', 'Registered'),
    ('EN-0008', 'STU001', 'SECR2213-261-01', 'Dropped'),
    ('EN-0009', 'STU002', 'SECV3104-261-01', 'Registered'),
    ('EN-0010', 'STU002', 'SECV2223-261-01', 'Registered'),
    ('EN-0011', 'STU002', 'SECJ2203-261-02', 'Registered'),
    ('EN-0012', 'STU002', 'SECD2523-261-01', 'Registered'),
    ('EN-0013', 'STU002', 'SECR2043-261-02', 'Registered'),
    ('EN-0014', 'STU002', 'SECI2143-261-02', 'Registered'),
    ('EN-0015', 'STU003', 'SECI2143-261-01', 'Registered'),
    ('EN-0016', 'STU003', 'SECJ2013-261-01', 'Registered'),
    ('EN-0017', 'STU003', 'SECV2113-261-01', 'Registered'),
    ('EN-0018', 'STU003', 'SECR2213-261-01', 'Registered'),
    ('EN-0019', 'STU001', 'SECR2213-262-02', 'Registered'),
    ('EN-0020', 'STU001', 'SECJ2203-262-03', 'Registered'),
    ('EN-0021', 'STU001', 'SECV2223-262-02', 'Registered'),
    ('EN-0022', 'STU002', 'SECR2213-262-02', 'Registered'),
    ('EN-0023', 'STU002', 'SECD2523-262-02', 'Registered'),
    ('EN-0024', 'STU002', 'SECI2143-262-03', 'Registered'),
    ('EN-0025', 'STU003', 'SECV2223-262-02', 'Registered'),
    ('EN-0026', 'STU003', 'SECD2523-262-02', 'Registered'),
    ('EN-0027', 'STU003', 'SECV2113-262-02', 'Registered'),
    ('EN-0028', 'STU003', 'SECV3104-262-02', 'Registered')
ON CONFLICT DO NOTHING;

INSERT INTO TIMETABLE_SLOT (slot_id, section_id, room_code, day_of_week, start_time, end_time, duration_hours) VALUES
    ('SL-26S1-001', 'SECR2043-261-01', 'BK1', 'Mon', '09:00:00', '11:00:00', 2),
    ('SL-26S1-002', 'SECR2043-261-01', 'BT1', 'Thu', '11:00:00', '12:00:00', 1),
    ('SL-26S1-003', 'SECR2043-261-02', 'BK1', 'Tue', '10:00:00', '12:00:00', 2),
    ('SL-26S1-004', 'SECV3104-261-01', 'DAL', 'Wed', '10:00:00', '12:00:00', 2),
    ('SL-26S1-005', 'SECJ2203-261-01', 'BK2', 'Mon', '14:00:00', '15:00:00', 1),
    ('SL-26S1-006', 'SECJ2203-261-02', 'BK3', 'Mon', '14:00:00', '16:00:00', 2),
    ('SL-26S1-007', 'SECJ2013-261-01', 'BK1', 'Thu', '14:00:00', '16:00:00', 2),
    ('SL-26S1-008', 'SECD2523-261-01', 'BK3', 'Tue', '08:00:00', '10:00:00', 2),
    ('SL-26S1-009', 'SECD2523-261-01', 'MPK1', 'Tue', '16:00:00', '17:00:00', 1),
    ('SL-26S1-010', 'SECV2223-261-01', 'MPK2', 'Wed', '10:00:00', '12:00:00', 2),
    ('SL-26S1-011', 'SECV2113-261-01', 'BK2', 'Tue', '13:00:00', '15:00:00', 2),
    ('SL-26S1-012', 'SECI2143-261-01', 'BK5', 'Thu', '08:00:00', '10:00:00', 2),
    ('SL-26S1-013', 'SECI2143-261-02', 'BK2', 'Wed', '15:00:00', '17:00:00', 2),
    ('SL-26S1-014', 'SECR2213-261-01', 'BK2', 'Wed', '14:00:00', '16:00:00', 2),
    ('SL-26S2-015', 'SECR2213-262-02', 'BK1', 'Mon', '08:00:00', '10:00:00', 2),
    ('SL-26S2-016', 'SECJ2203-262-03', 'BK2', 'Mon', '11:00:00', '13:00:00', 2),
    ('SL-26S2-017', 'SECV2223-262-02', 'MPK2', 'Tue', '10:00:00', '12:00:00', 2),
    ('SL-26S2-018', 'SECD2523-262-02', 'BK3', 'Wed', '14:00:00', '16:00:00', 2),
    ('SL-26S2-019', 'SECV3104-262-02', 'DAL', 'Wed', '09:00:00', '11:00:00', 2),
    ('SL-26S2-020', 'SECI2143-262-03', 'BK5', 'Thu', '10:00:00', '12:00:00', 2),
    ('SL-26S2-021', 'SECV2113-262-02', 'CGML', 'Fri', '09:00:00', '11:00:00', 2)
ON CONFLICT DO NOTHING;

COMMIT;
