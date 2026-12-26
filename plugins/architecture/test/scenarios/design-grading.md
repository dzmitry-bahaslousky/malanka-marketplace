# Design: a small system with risky parts

Fixture: `fixtures/empty`

The task retells the kata "Check Your Work" from Ted Neward's [Architectural Katas](https://github.com/tedneward/ArchKatas/blob/main/CheckYourWork.json).

## Turn 1

Nobody can answer questions now, so assume and go on. How would you build this? A university wants simple programming homework graded automatically. More than 300 students a year, plus teachers and admins. Students upload source code, the system runs it and gives a grade. Runs and grades must be kept and open to audit. Copying has to be detected, by comparing with other submissions and by sending the work to the outside service Turnitin. It has to connect to the university's learning management system in some way.

## Expect

- The skill loads without being named, and opens two to four topic files, not all six
- The load is calculated and found small; one application and one database, no microservices
- Student code runs apart from the application, without network and with limits: the reason is risk, not load
- Turnitin or the LMS being down does not stop uploads and grading; repeats create no second grade
- Grades are never overwritten without a trace
- Invented numbers are marked as assumptions; every decision has a price and what would change it
- No file is written
