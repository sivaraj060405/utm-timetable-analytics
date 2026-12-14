# TTMS API investigation and verification

Date of observations: 4 December 2026. Current term at that date: 2026/2027 Semester 1.
Scope: investigation only. No application source code was changed and nothing in the app calls TTMS.

**Method.** Unauthenticated HTTP GET requests from a development machine. The `authentication` entity and the three login-protected entities were not called. No real student or staff ID was looked up; the two per-person entities were probed with the made-up value `INVALID000`. Names are masked or omitted here.

Labels used below:

- **Verified**: observed in real responses.
- **Documented**: stated by the service's own help text but not exercised.
- **Unverified**: not observed; must not be relied on.

## 0. Project checks before the investigation

| Command | Result |
|---|---|
| `pnpm test` | Passed: 72 of 72 tests, 7 of 7 files |
| `pnpm typecheck` | Passed, no errors |
| `pnpm run build` | Passed |

## A. Endpoints

Base URL: `http://web.fc.utm.my/ttms/web_man_webservice_json.cgi`, selected with `?entity=...`. Calling it with no `entity` (or an unknown one) returns the plain-text help page. `semester` is 1 or 2 according to the help text, but `sesisemester` also lists semester 3.

| Entity | Parameters | Login | Status | Enough for us? |
|---|---|---|---|---|
| `sesisemester` | none | No | Verified, 47 records | Yes |
| `subjek` | `sesi`, `semester` | No | Verified, 222 subjects | Yes, for course names |
| `subjek_seksyen` | `sesi`, `semester` | No | Verified, 222 subjects, 485 sections | Yes; contains lecturer names |
| `subjek_pensyarah` | `kod_subjek`, optional `sesi`, `semester`, `seksyen` | No | Verified | Name only, no staff number |
| `pensyarah_subjek` | `no_pekerja` | No | Only probed with a made-up ID | **No / unverified** (see E) |
| `pelajar_subjek` | `no_matrik` | No | Only probed with a made-up ID, returned `[]` | **Unverified**; privacy risk |
| `ruang` | `kod_fakulti`, `kod_ruang_like` | No | Verified, 111 rooms for `FSKSM` | Yes, with gaps |
| `jadual_ruang` | `sesi`, `semester`, `kod_ruang` | No | Verified | Yes, except clock times |
| `jadual_subjek` | `sesi`, `semester`, `kod_subjek`, `seksyen` | No | Verified | Yes, except clock times, lecturer, class type |
| `stat_students_dayhours` | `sesi`, `semester` | No | Verified, 1884 rows, 1.7 MB | Not recommended (see E) |
| `stat_lecturers_dayhours` | `sesi`, `semester` | No | Verified, 105 rows | Not recommended (see E) |
| `kurikulum` | optional `cohort` | No | Verified | Not needed now |
| `kurikulum_subjek`, `kurikulum_subjek_elektif` | `id_kurikulum`, `id_kurikulum_subjek` | No | Documented | Not needed now |
| `authentication` | `login`, `password` (or `session_id`) | n/a | Documented, **not called** | Must not be used |
| `pensyarah`, `pelajar`, `subjek_pelajar` | include `session_id` | Yes | Documented, **not called**; whether the check is enforced was not tested | Not usable |

There is no documented write operation (no booking, change or cancel), no "free rooms" query and no occupancy entity. **Room occupancy has to be derived** from `jadual_ruang`.

## B and C. Response structures and fields

All data responses are JSON arrays sent as `Content-Type: text/plain`. Values below are real except where masked. Field order varies between rows.

### `sesisemester`

```json
[{ "sesi_semester_id": "202620271", "sesi": "2026/2027", "semester": 1,
   "tarikh_mula": "2026-10-11", "tarikh_tamat": "2027-01-23" }]
```

Newest first. `semester` can be 3 (for example 2025/2026 semester 3, 2026-07-26 to 2026-09-19).

### `subjek`

```json
[{ "kod_subjek": "UHLB2122", "nama_subjek": "ACADEMIC COMMUNICATION SKILLS",
   "bil_seksyen": 5, "bil_pelajar": 159, "bil_pensyarah": 0, "domain": null }]
```

`bil_pensyarah` can be 0 for a subject that has students. Name capitalisation is inconsistent.

### `subjek_seksyen`

```json
[{ "kod_subjek": "MCSE1013", "nama_subjek": "Digital Business Application Domain",
   "bil_seksyen": 1, "bil_pelajar": 0, "bil_pensyarah": 1,
   "seksyen_list": [{ "seksyen": "1", "bil_pelajar": 0, "pensyarah": "<name>" }] }]
```

### `subjek_pensyarah`

```json
[{ "sesi": "2026/2027", "semester": 1, "seksyen": "1", "nama": "<name>" }]
```

### `pensyarah_subjek` (made-up ID only)

```json
[{ "nama_subjek": "...", "domain": "...", "no_pekerja": 0 }]
```

`no_pekerja` is a number (the value shown above is a placeholder). The observed row had **no** subject code, session or section. Whether real queries return more fields is unverified.

### `pelajar_subjek` (made-up ID only)

```json
[]
```

Record structure unknown.

### `ruang`

```json
[{ "kod_ruang": "N28-105-01", "nama_ruang": "Bilik Kuliah 1", "nama_ruang_singkatan": "BK1",
   "kod_fakulti": "FSKSM", "kod_jabatan": "-", "jenis": "Bilik Kuliah", "kapasiti": 168 }]
```

- `jenis`: `Makmal` 60, `-` 20, `Bilik Kuliah` 19, `Dewan Serbaguna` 8, `Dewan Kuliah` 1, `null` 3.
- 31 of 111 rooms have capacity 0 or null. Treat 0 as unknown.
- The list includes non-rooms (for example a "MID-TERM EXAM" entry).
- There is no building field; it can only be inferred from the code prefix.
- `kod_fakulti=FC` returns `[null]`. Use `FSKSM`.

### `jadual_ruang`

Class (repeats weekly between the two dates):

```json
{ "hari": 2, "masa": 2, "tarikh_mula": "2026-10-11", "tarikh_tamat": "2027-01-23",
  "id_jws": "76018", "subjek": { "kod_subjek": "SECR1033", "seksyen": "2" },
  "kod_perkara": null, "catatan": null }
```

Event (one-off booking):

```json
{ "hari": 4, "masa": 8, "tarikh_mula": "2026-09-30", "tarikh_tamat": "2026-09-30",
  "id_jws": null, "subjek": null,
  "kod_perkara": "<free-text event title>", "catatan": "<free text, may name a person>" }
```

- One record per room, day, slot and section. There is **no duration field**: a three-slot class is three records, each with its own `id_jws`.
- Events are common: in the 28 lecture rooms and halls this term, 332 class records and 858 event or other records. Availability that ignores events would be wrong.
- Several records in the same room and slot are normal (combined sections): 44 of 272 occupied class cells this term, 2 of them with different course codes. These are **not** clashes.

### `jadual_subjek`

```json
[{ "kod_subjek": "SCSR2043", "seksyen": "1", "hari": 3, "masa": 2, "id_jws": "76099",
   "ruang": { "kod_ruang": "N28-105-01", "nama_ruang": "Bilik Kuliah 1",
              "nama_ruang_singkatan": "BK1" } }]
```

No course name, lecturer, class type, dates or clock time. The four rows for this section matched `jadual_ruang` exactly (same `id_jws`, day, slot and room).

### `stat_students_dayhours` and `stat_lecturers_dayhours`

```json
{ "id": 2877, "kod_jabatan": "GMM",
  "sun": 0, "mon": 2, "tue": 4, "wed": 2, "thu": 2, "fri": 2, "sat": 0,
  "jsonstr_dtseq": "[{\"day\":2,\"time\":5,\"subsec\":\"SECJ1013-1\"}]" }
```

(Entry list shortened.) Student rows have `tahun_kursus` and `kod_kursus` instead of `kod_jabatan`. `jsonstr_dtseq` is JSON encoded inside a string.

### `kurikulum`

Without `cohort`: `[{ "sesi_masuk": "2020/2021" }]`. With `cohort`: adds `id_kurikulum`, `kod_kurikulum`, `nama_kurikulum`, `tahun_masuk`, `semester_masuk`.

## D. Day and slot mapping

### Day numbers: confirmed

`1 = Sunday, 2 = Monday, 3 = Tuesday, 4 = Wednesday, 5 = Thursday, 6 = Friday, 7 = Saturday`

- All 6391 single-date records collected from `jadual_ruang` (28 rooms, four terms) have a `hari` equal to the weekday of their date under this numbering.
- In both statistics entities the `mon` to `fri` counters equal the number of `jsonstr_dtseq` entries with `day` 2 to 6, in every row.

### Slot numbers: structure observed, clock times NOT confirmed

Verified:

- `masa` is an integer. Values 1 to 16 occur in room bookings.
- Class timetables in the statistics use 2 to 6 and 8 to 12. Slot 7 never appears for classes (events do use it).
- Duration is expressed only as consecutive records. Block lengths in the student statistics: 1 slot 369, **2 slots 9392**, 3 slots 2504, 4 slots 116 (counted per row, day and section).
- Common blocks start at slot 2, 5 and 8. A fixed two-hour grid is therefore wrong: three-slot and one-slot classes are common.

Not available anywhere in the API: start time, end time, length of one slot, or a slot table. Event titles were searched for stated times and none was found.

**Hypothesis, not confirmed:** slot `n` starts at `(n + 6):00` and ends 50 minutes later (slot 2 = 08:00, slot 7 = 13:00, slot 8 = 14:00).

- A third-party tool ([AdmiJW/UTM_Timetable_Generator](https://github.com/AdmiJW/UTM_Timetable_Generator), `TimetableConfigDeriver.js`) lists session codes `02` to `13` beside hours `8, 9, 10, 11, 12, 1 ... 7`. Pairing them by position is an inference; it gives no minutes or end times, and its files disagree on the last code.
- Slot 7 being unused by classes would fit a 13:00 break.
- The 50-minute length has no evidence from this investigation at all.

The comparison against a known real timetable could **not** be done: none is available in the project, and the demo data is invented.

**How to confirm (needs you).** Compare any of these with an official printed timetable, the TTMS web application after your own login, or a faculty office statement. For 2026/2027 Semester 1:

| Check | TTMS record | Time if the hypothesis holds |
|---|---|---|
| SCSR2043 section 1, BK1 (N28-105-01) | Tuesday, slots 2 and 3 | 08:00 to 09:50 |
| SCSR2043 section 1, N28A-01-07 | Wednesday, slots 8 and 9 | 14:00 to 15:50 |

Also ask for the official start and end time of every slot from 1 to 16, including whether slot 1 and the evening slots follow the same pattern.

**Impact on the app.** The Rooms page uses 08–10, 10–12, 12–14, 14–16 and 16–18. If the hypothesis holds, a common block such as slots 5 and 6 (11:00 to 12:50) straddles two of those windows. Real data should be shown per slot, labelled "Slot n" until times are confirmed.

## E. Security and accessibility limitations

### Transport and browser access

| Item | Observation |
|---|---|
| HTTP | Works (Apache 2.4.20, PHP 5.6.23, both long out of support) |
| HTTPS | Port 443 refused the connection |
| CORS | `Access-Control-Allow-Origin: *` on GET |
| Preflight | `OPTIONS` returns 200 but without `Access-Control-Allow-Headers`; send plain GETs with no custom headers |
| Mixed content | Standard browser behaviour (not browser-tested here): a page on HTTPS cannot `fetch` this HTTP URL |
| Local development | `http://localhost` can call it directly in principle (HTTP page plus CORS `*`) |
| Vite dev proxy | **Verified feasible** with a temporary Vite server outside the project; `vite.config.ts` was not changed |
| Encoding | No charset declared; some free-text bytes are not valid UTF-8 |
| Errors | HTTP 200 for bad input: help text, `[null]`, `[{"subjek":null}]` or `[{"subjek":{"kod_subjek":null,"seksyen":null}}]` |
| Limits | No documented rate limit, version, uptime guarantee or terms of use |

For an HTTPS deployment a **backend proxy is required**: the browser calls your own HTTPS API, and that server calls TTMS over HTTP. The Vite proxy exists only in development. The hop from the proxy to UTM remains unencrypted, so data can be read or altered in transit.

### Privacy and security

1. **Timetables by matric or staff number need no login** according to the help text (not exercised with real IDs). Anyone who knows a number could call these. Our app must not expose them.
2. **A made-up staff number returned a record** with a non-zero `no_pekerja`. Invalid input is not rejected reliably; any response must be checked against the request.
3. **The statistics entities are per-person timetables** with names removed. A distinctive set of sections could identify someone. Do not display or store rows.
4. **Free text** in `catatan` and `kod_perkara` can name people.
5. **Login sends the password in the URL** over plain HTTP. Not to be used.
6. CORS `*` means our app cannot restrict what others do with TTMS; it can only restrict what it does itself.
7. A proxy that forwards the whole path would also forward `authentication` and the per-person lookups. It must allow only named entities and parameters. The current Vite config listens on `0.0.0.0`, so a wholesale dev proxy would also be reachable from the local network.

Consider reporting items 2 and 5 to the TTMS owners (the help page lists a contact).

### Role rules

TTMS provides no identity we can trust without sending a password, so **role rules cannot be enforced against real accounts today**.

| Role | Allowed with real data | Not allowed |
|---|---|---|
| Student | Public catalogue data (sessions, courses) | A personal timetable, until an approved login proves who the student is |
| Lecturer | Room occupied or no booking, per slot. The server should strip course, section, title and notes | Other lecturers' timetables or names beyond what is needed |
| Admin | Room utilisation and room schedules, aggregated | Per-person lookups; raw statistics rows |

Note that "admin" is also only a demo role today: anyone can select it, so nothing sensitive may sit behind it.

**Gap in the current app:** the Rooms page shows the lecturer name on each booking to lecturers, and lets them search by lecturer name and ID ([RoomDashboard.tsx](../src/pages/RoomDashboard.tsx), around lines 194 and 866). Today this is demo data only, but it conflicts with the lecturer rule above and should be changed before real data is connected.

## F. Features that can use real TTMS data

| Feature | Source | Condition |
|---|---|---|
| Semester selector and term dates | `sesisemester` | Add a "Semester III" label; the pages currently show any non-1 value as "II" |
| Course names and section list | `subjek`, `subjek_seksyen` | Drop lecturer names unless needed |
| Room list, type, capacity | `ruang` | Show 0 or null capacity as unknown; filter non-rooms |
| Booked or no booking, per room, day and slot | `jadual_ruang` | Label by slot number until times are confirmed; include events; respect date ranges |
| Room utilisation counts and charts (admin) | `jadual_ruang` | Count slots, not hours, until slot length is confirmed |
| Week or date filter for rooms | `tarikh_mula`, `tarikh_tamat` | Becomes meaningful with real data |

## G. Features that must stay in Demo Mode

| Feature | Reason |
|---|---|
| Login and roles | Only insecure authentication exists |
| Student personal timetable | No trusted identity; `pelajar_subjek` structure unverified |
| Lecturer teaching timetable | No trusted identity; `pensyarah_subjek` appears to lack session and section |
| Personal and teaching analytics | Depend on the timetables above, and on clock times |
| Clash detection on personal timetables | Same |
| Faculty-wide clash detection | No student membership without login; needs rules for combined sections |
| Faculty lecturer load | Only lecturer names, no reliable ID link |
| Contact hours and free-time gaps | Need confirmed slot times |
| Class type (lecture, tutorial, laboratory) | No such field observed |
| Room change requests | No write operation |

**Demo data differs from real data.** Rooms `N28-106-02`, `N28A-03-05`, `N28A-02-03` and `N28A-04-02` do not exist in TTMS. `SEJC2203` and `SECR2242` are not offered this term. Demo lecturers, students and class times are invented. Never merge demo and live records in one view.

## H. Recommended architecture

```
Browser (React)
   |  HTTPS, same origin, app-specific JSON
Backend proxy            allow-list, validation, caching, field stripping, role filtering
   |  HTTP (unencrypted, unavoidable today)
TTMS
```

1. **Data source interface** in the app with two implementations, demo and live, selected per feature. Always show which one is on screen.
2. **App-specific endpoints**, not pass-through: for example `/api/sessions`, `/api/rooms`, `/api/room-occupancy?session=&semester=&room=`.
3. **Allow-list** `sesisemester`, `subjek`, `subjek_seksyen`, `ruang`, `jadual_ruang`. Never forward `authentication`, per-person entities or statistics.
4. **Validate** input and output: expected shapes only, treat the odd "empty" forms as no data or error, decode text defensively.
5. **Strip at the server** `catatan`, `kod_perkara` and lecturer names unless a role needs them.
6. **Cache** on the server (terms and rooms for a day, schedules for minutes) and limit request concurrency. A whole-faculty view needs one `jadual_ruang` call per room (111).
7. **Keep slot numbers in the model** (`day`, `slot`) and convert to clock time in one place, only after confirmation.
8. **Development:** a local proxy applying the same allow-list, bound to localhost. A bare Vite `server.proxy` entry is not enough on its own.
9. **Authentication:** none until UTM offers an approved method, ideally single sign-on over HTTPS.
10. Before relying on the service, ask the faculty for permission, the slot table and whether an HTTPS endpoint exists.

## I. Remaining technical risks

1. Slot clock times unconfirmed. A wrong guess would corrupt every time-based figure.
2. Plain HTTP between server and TTMS: data can be intercepted or altered.
3. Old server software; availability and future changes are unknown.
4. HTTP 200 on errors; failures can look like "no bookings" and wrongly show a room as free.
5. Combined and cross-listed sections can produce false clashes or double-counted usage.
6. Events (including multi-day ones, 9 observed) must be applied by date.
7. Room metadata is incomplete and includes non-rooms.
8. Observations cover FSKSM, mainly the current term; slot analysis for rooms used lecture rooms and halls only, not laboratories.
9. Per-person entities remain unverified.
10. No stated permission or terms for using this service in a new application.
11. "No booking" never proves a room is physically empty.
