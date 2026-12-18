-- =====================================================================
-- PostgreSQL seed data: UTM Faculty of Computing, 2026/2027 Semester 1 and 2.
-- REALISTIC SAMPLE DATA. Course codes, course names and the N28 / N28A
-- rooms follow the Faculty of Computing structure; the people, sections,
-- times and enrolments are invented and are not live TTMS records.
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
--   A25CS0101-0103  first-year students, STF1006-STF1012 more lecturers
--
-- seed-marker: SL-26S2-044
-- The server re-runs this file when the slot above is missing, so new
-- rows reach an existing database. ON CONFLICT DO NOTHING keeps it safe.
-- =====================================================================

BEGIN;

INSERT INTO "USER" (user_id, matric_or_staff_no, password_hash, full_name, email, role, faculty_code) VALUES
    ('STU001', 'A24CS0001', 'scrypt$16384$8$1$PvIn8W6ITCDE+wyFtOAOgQ==$44mwxVM7zo8ZeuB+Im8I+2e0gQgSnU38mro6oZz6QL8=', 'Nur Aina Sofea binti Rahman', 'aina.sofea@graduate.utm.my', 'Student', 'FC'),
    ('STU002', 'A24CS0002', 'scrypt$16384$8$1$WMtcNFT6tNN95VPSR5J0hA==$gYTYkTk4zO65nWkJXqRaj1BBrreUNupSRna7tT0j21M=', 'Muhammad Haziq bin Azlan', 'haziq.azlan@graduate.utm.my', 'Student', 'FC'),
    ('STU003', 'A24CS0003', 'scrypt$16384$8$1$/DXTdw2sL2tJrzt5bD/tHw==$ikoFiZ3KolS9dy5rSsxwltiUX+bY4gmv66q0dlLlVM4=', 'Tan Jia Xin', 'tan.jiaxin@graduate.utm.my', 'Student', 'FC'),
    ('LEC001', 'STF1001', 'scrypt$16384$8$1$1Ut2BehySSL26P6lz3s5/Q==$cyHbjo+iuna1SwyJ2sLB1X/XqoM3MUdIjTGoZFFZ4ys=', 'Dr. Nur Aisyah binti Ahmad', 'nuraisyah@utm.my', 'Lecturer', 'FC'),
    ('LEC002', 'STF1002', 'scrypt$16384$8$1$4ihcNjWS3fmMs+9Pl4xrdQ==$PY7PCvZuf392tfEBWCrR+eTgW9R89MFEzwQ7c+MAKJY=', 'Dr. Amir Hakim bin Yusof', 'amirhakim@utm.my', 'Lecturer', 'FC'),
    ('LEC003', 'STF1003', 'scrypt$16384$8$1$26v2mbCyJxIg8NapFwzYoQ==$PumTLgcwfPE3xq62AeJmWa6MZ5hupsu9MqP0p7QEKn8=', 'Dr. Siti Hajar binti Kamal', 'sitihajar@utm.my', 'Lecturer', 'FC'),
    ('LEC004', 'STF1004', 'scrypt$16384$8$1$b5Lne1EMQ2gi/sZ9YJVfeA==$ZYoE01IJRvVrHH4cO+mo1eOnmpEJPDaKbEJZlJRDD/Y=', 'Dr. Lim Wei Jie', 'limweijie@utm.my', 'Lecturer', 'FC'),
    ('LEC005', 'STF1005', 'scrypt$16384$8$1$fLzlFjf/41i82apWvrM8yg==$fxZTSAwyMmfzkTUJh9Qn2zI9Lsvqw2i208mVYXJTh3Y=', 'Dr. Farah Nadia binti Ismail', 'farahnadia@utm.my', 'Lecturer', 'FC'),
    ('LEC006', 'STF1006', 'scrypt$16384$8$1$S6zv1kHTGnxu2qlNpWon9A==$vwMRb9qrWdCFRhUSoTi+kQI0o3j+q+rbtUNUHBgpy0k=', 'Dr. Mohd Faizal bin Hassan', 'mfaizal@utm.my', 'Lecturer', 'FC'),
    ('LEC007', 'STF1007', 'scrypt$16384$8$1$bhziQ9UEGB/llCTY3YnLrQ==$ipBOAOV2ql2w/mos+Z7721WEvjrpjN1yOKref18n2Po=', 'Dr. Norhaslinda binti Zakaria', 'norhaslinda@utm.my', 'Lecturer', 'FC'),
    ('LEC008', 'STF1008', 'scrypt$16384$8$1$WFDv/Q1PHoufhEvtC7ivXg==$it8LJKyYp1P+58/2grtWEjeoKbhcsJaw8kGpS/TiT3o=', 'Dr. Kavitha a/p Ramasamy', 'kavitha.r@utm.my', 'Lecturer', 'FC'),
    ('LEC009', 'STF1009', 'scrypt$16384$8$1$gCmrNQn0SXb+WwOkiT1/MA==$QIuOyEhRJ/MHXvIZVZUAPNrBJ42+5fdPnwwzgiU7J24=', 'Dr. Chong Mei Ling', 'chongmeiling@utm.my', 'Lecturer', 'FC'),
    ('LEC010', 'STF1010', 'scrypt$16384$8$1$FZE+F7f+PMA5wuFumuBxLQ==$wVSlRxGZQ0SfzINcI/oOzbKusnvNnWJJSStyGJHHqFg=', 'Ts. Dr. Azman bin Ibrahim', 'azman.ibrahim@utm.my', 'Lecturer', 'FC'),
    ('LEC011', 'STF1011', 'scrypt$16384$8$1$XuhjdDoAMYIO6UspwtMURA==$Ii6m7gXq8FF18UF1Ed0z+j3JeunHKYCoqJJTdcD+x/w=', 'Dr. Rajesh a/l Subramaniam', 'rajesh.s@utm.my', 'Lecturer', 'FC'),
    ('LEC012', 'STF1012', 'scrypt$16384$8$1$a6AGCXmwb0Ac3EFa+QPUFg==$wVCjbdUNzgip/B1czcgk/43YrAzbS/YgMFAL28yOjJg=', 'Dr. Zuraini binti Othman', 'zuraini.othman@utm.my', 'Lecturer', 'FC'),
    ('STU004', 'A24CS0004', 'scrypt$16384$8$1$3e+Xd3fDuS2HGJCyBdKeIg==$SgqIwS8uXzU8jhYAf8H5FSA1WOKSSO+glWxuzMtRTJ0=', 'Nur Batrisyia binti Ahmad Fauzi', 'batrisyia@graduate.utm.my', 'Student', 'FC'),
    ('STU005', 'A24CS0005', 'scrypt$16384$8$1$IlPrKWiPeY11gmAEuc8PGg==$zwjPb64Fa79qjyT8GH0/i0L6kpMvaNuBKIOcq4dKzac=', 'Lim Kai Xuan', 'lim.kaixuan@graduate.utm.my', 'Student', 'FC'),
    ('STU006', 'A25CS0101', 'scrypt$16384$8$1$qbsik3Ex8JzPsxcNLLhPng==$DfVJQueZcxO5qU8Nw/e5QUirZjNxsiPpFcCi1w+ST+s=', 'Ahmad Danial bin Zulkifli', 'ahmad.danial@graduate.utm.my', 'Student', 'FC'),
    ('STU007', 'A25CS0102', 'scrypt$16384$8$1$pjODmlt/nmV+W+F/c6Vf6g==$/6PHcH7UxYIZt5EbJMygUs8fnClJCV8dlgs9EHm/WUk=', 'Lee Wen Hui', 'lee.wenhui@graduate.utm.my', 'Student', 'FC'),
    ('STU008', 'A25CS0103', 'scrypt$16384$8$1$Xo34jin9oU1iJbBN7Dj6WA==$dvJgGP1Ko2cQ+ToiiI1umGf+7sRWtJNr+xVbLF4lEPQ=', 'Priya a/p Muthu', 'priya.muthu@graduate.utm.my', 'Student', 'FC'),
    ('ADM001', 'ADM1001', 'scrypt$16384$8$1$rK1/E3GLFq83MTx99BRL9A==$U2xADvvo3Qz8hb4FbXc3Dei3zIpu0YMxv0DXGcz0b28=', 'Puan Rohana binti Salleh', 'rohana.salleh@utm.my', 'Admin', 'FC'),
    ('ADM002', 'ADM1002', 'scrypt$16384$8$1$E4FhBw4ohQdy0GX7F91LZA==$Ez/xWI1rPegfXBUtSnuqv00il9xIea3oiJ/l24HKUzo=', 'Encik Kamarul Ariffin bin Musa', 'kamarul.ariffin@utm.my', 'Admin', 'FC'),
    ('ADM003', 'ADM1003', 'scrypt$16384$8$1$hkNwpfIHGjxoIb+bGhmREg==$KcSizI7bVYXRIcSyG+PRifau6b0TqJ62vPo+r9jOPIw=', 'Cik Nadia Syahirah binti Omar', 'nadia.syahirah@utm.my', 'Admin', 'FC')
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
    ('SECV2223', 'Web Programming', 3, 'FC'),
    ('SECJ1013', 'Programming Technique I', 3, 'FC'),
    ('SECR1013', 'Digital Logic', 3, 'FC'),
    ('SECI1013', 'Discrete Structure', 3, 'FC'),
    ('SECP1513', 'Technology and Information System', 3, 'FC'),
    ('SECJ1023', 'Programming Technique II', 3, 'FC'),
    ('SECD2613', 'System Analysis and Design', 3, 'FC')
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
    ('UXLAB', 'UX Laboratory', 'N28A', 'Lab', 30),
    ('BK4', 'Bilik Kuliah 4', 'N28', 'Lecture Room', 120),
    ('BK6', 'Bilik Kuliah 6', 'N28', 'Lecture Room', 80),
    ('MPK3', 'Makmal Pengajaran Komputer 3', 'N28A', 'Lab', 40),
    ('MPK4', 'Makmal Pengajaran Komputer 4', 'N28A', 'Lab', 40),
    ('BT2', 'Bilik Tutorial 2', 'N28A', 'Tutorial Room', 40)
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
    ('SECV2113-262-02', 'SECV2113', 'LEC004', '02', '2026/2027', 2, 35),
    ('SECJ1013-261-01', 'SECJ1013', 'LEC006', '01', '2026/2027', 1, 70),
    ('SECJ1013-261-02', 'SECJ1013', 'LEC006', '02', '2026/2027', 1, 66),
    ('SECR1013-261-01', 'SECR1013', 'LEC007', '01', '2026/2027', 1, 72),
    ('SECR1013-261-02', 'SECR1013', 'LEC007', '02', '2026/2027', 1, 64),
    ('SECI1013-261-01', 'SECI1013', 'LEC008', '01', '2026/2027', 1, 75),
    ('SECP1513-261-01', 'SECP1513', 'LEC009', '01', '2026/2027', 1, 80),
    ('SECJ1023-261-01', 'SECJ1023', 'LEC010', '01', '2026/2027', 1, 58),
    ('SECD2613-261-01', 'SECD2613', 'LEC011', '01', '2026/2027', 1, 54),
    ('SECD2613-261-02', 'SECD2613', 'LEC012', '02', '2026/2027', 1, 47),
    ('SECJ1023-262-02', 'SECJ1023', 'LEC006', '02', '2026/2027', 2, 62),
    ('SECI1013-262-02', 'SECI1013', 'LEC008', '02', '2026/2027', 2, 68),
    ('SECP1513-262-02', 'SECP1513', 'LEC009', '02', '2026/2027', 2, 74),
    ('SECJ1013-262-03', 'SECJ1013', 'LEC010', '03', '2026/2027', 2, 60),
    ('SECD2613-262-03', 'SECD2613', 'LEC011', '03', '2026/2027', 2, 45)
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
    ('EN-0028', 'STU003', 'SECV3104-262-02', 'Registered'),
    ('EN-0029', 'STU004', 'SECJ1023-261-01', 'Registered'),
    ('EN-0030', 'STU004', 'SECD2613-261-01', 'Registered'),
    ('EN-0031', 'STU004', 'SECR2043-261-01', 'Registered'),
    ('EN-0032', 'STU004', 'SECJ2013-261-01', 'Registered'),
    ('EN-0033', 'STU004', 'SECV2113-261-01', 'Registered'),
    ('EN-0034', 'STU005', 'SECJ1023-261-01', 'Registered'),
    ('EN-0035', 'STU005', 'SECD2613-261-02', 'Registered'),
    ('EN-0036', 'STU005', 'SECI2143-261-02', 'Registered'),
    ('EN-0037', 'STU005', 'SECV2223-261-01', 'Registered'),
    ('EN-0038', 'STU006', 'SECJ1013-261-01', 'Registered'),
    ('EN-0039', 'STU006', 'SECR1013-261-01', 'Registered'),
    ('EN-0040', 'STU006', 'SECI1013-261-01', 'Registered'),
    ('EN-0041', 'STU006', 'SECP1513-261-01', 'Registered'),
    ('EN-0042', 'STU007', 'SECJ1013-261-02', 'Registered'),
    ('EN-0043', 'STU007', 'SECR1013-261-02', 'Registered'),
    ('EN-0044', 'STU007', 'SECI1013-261-01', 'Registered'),
    ('EN-0045', 'STU007', 'SECP1513-261-01', 'Registered'),
    ('EN-0046', 'STU008', 'SECJ1013-261-01', 'Registered'),
    ('EN-0047', 'STU008', 'SECR1013-261-02', 'Registered'),
    ('EN-0048', 'STU008', 'SECI1013-261-01', 'Registered'),
    ('EN-0049', 'STU008', 'SECP1513-261-01', 'Dropped'),
    ('EN-0050', 'STU004', 'SECJ1023-262-02', 'Registered'),
    ('EN-0051', 'STU004', 'SECD2613-262-03', 'Registered'),
    ('EN-0052', 'STU006', 'SECJ1023-262-02', 'Registered'),
    ('EN-0053', 'STU006', 'SECI1013-262-02', 'Registered'),
    ('EN-0054', 'STU006', 'SECP1513-262-02', 'Registered'),
    ('EN-0055', 'STU007', 'SECJ1023-262-02', 'Registered'),
    ('EN-0056', 'STU007', 'SECP1513-262-02', 'Registered')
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
    ('SL-26S2-021', 'SECV2113-262-02', 'CGML', 'Fri', '09:00:00', '11:00:00', 2),
    ('SL-26S1-022', 'SECJ1013-261-01', 'BK4', 'Mon', '08:00:00', '10:00:00', 2),
    ('SL-26S1-023', 'SECJ1013-261-01', 'MPK3', 'Wed', '08:00:00', '10:00:00', 2),
    ('SL-26S1-024', 'SECJ1013-261-02', 'BK4', 'Tue', '14:00:00', '16:00:00', 2),
    ('SL-26S1-025', 'SECJ1013-261-02', 'MPK3', 'Thu', '14:00:00', '16:00:00', 2),
    ('SL-26S1-026', 'SECR1013-261-01', 'BK6', 'Mon', '10:00:00', '12:00:00', 2),
    ('SL-26S1-027', 'SECR1013-261-01', 'BT2', 'Thu', '10:00:00', '11:00:00', 1),
    ('SL-26S1-028', 'SECR1013-261-02', 'BK6', 'Wed', '14:00:00', '16:00:00', 2),
    ('SL-26S1-029', 'SECI1013-261-01', 'BK5', 'Tue', '08:00:00', '10:00:00', 2),
    ('SL-26S1-030', 'SECI1013-261-01', 'BK4', 'Fri', '10:00:00', '12:00:00', 2),
    ('SL-26S1-031', 'SECP1513-261-01', 'BK4', 'Mon', '14:00:00', '16:00:00', 2),
    ('SL-26S1-032', 'SECP1513-261-01', 'MPK4', 'Fri', '08:00:00', '10:00:00', 2),
    ('SL-26S1-033', 'SECJ1023-261-01', 'MPK3', 'Tue', '10:00:00', '12:00:00', 2),
    ('SL-26S1-034', 'SECJ1023-261-01', 'MPK4', 'Thu', '08:00:00', '10:00:00', 2),
    ('SL-26S1-035', 'SECD2613-261-01', 'BK4', 'Wed', '10:00:00', '12:00:00', 2),
    ('SL-26S1-036', 'SECD2613-261-01', 'BT2', 'Fri', '14:00:00', '16:00:00', 2),
    ('SL-26S1-037', 'SECD2613-261-02', 'BK5', 'Mon', '16:00:00', '18:00:00', 2),
    ('SL-26S1-038', 'SECD2613-261-02', 'BK4', 'Thu', '16:00:00', '18:00:00', 2),
    ('SL-26S2-039', 'SECJ1023-262-02', 'MPK3', 'Mon', '10:00:00', '12:00:00', 2),
    ('SL-26S2-040', 'SECJ1023-262-02', 'MPK3', 'Wed', '14:00:00', '16:00:00', 2),
    ('SL-26S2-041', 'SECI1013-262-02', 'BK4', 'Tue', '08:00:00', '10:00:00', 2),
    ('SL-26S2-042', 'SECP1513-262-02', 'BK6', 'Thu', '14:00:00', '16:00:00', 2),
    ('SL-26S2-043', 'SECJ1013-262-03', 'MPK4', 'Fri', '08:00:00', '10:00:00', 2),
    ('SL-26S2-044', 'SECD2613-262-03', 'BK2', 'Tue', '14:00:00', '16:00:00', 2)
ON CONFLICT DO NOTHING;

COMMIT;
