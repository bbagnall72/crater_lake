# Play recordings

Each gzip file contains UTF-8 JSON Lines. The first line is a header with
`version` (currently 1), `build`, `session` (UUID), `started` (UTC ISO time),
`part` (starting at 1), `area` (at part opening), `userAgent`, `units`, `frameRate`
(measured frames per second), and `columns` (the ordered sample field names).
Parts close after about 30 seconds, when the page goes hidden, or when play ends.
Paths use UTC: `play-logs/YYYY-MM-DD/HHMMSS-<session>/001.jsonl.gz` for the first part.

Array lines are samples. `frame` counts game updates and `area` identifies the
current area. Session time includes pauses and game time sums update steps.
Frame time is the elapsed time between rendered frames. All times are seconds.
Poses are in world space with an XYZW quaternion. Positions, surface distances,
and target gaps are in metres (0.0001 m precision). Linear velocity is in m/s,
spin in turns/s, and target angle in turns (0.001 turn precision). Controller
pose is the XR grip pose. Drawn pose is the hand model transform. Axes and
button values are normalized, and bit N of `buttons` is gamepad button N.
`near` and `pointing` track interaction candidates. Held state includes the
physics strain, `stuck` (numeric or `"fixed"`), fitting state, and lever mode.
Part values use their mechanism's units. Unavailable fields are null.

Object lines are events with `time` (session seconds), `hand` (`left`, `right`,
or null), and `event`. Optional `data` is the area, selected item, toast,
error, flag, or numeric measurement, depending on the event. Grabs give the
ID, distance, and centred/pinched state. Misses list up to three closest
candidates. Prop releases and slips give linear velocity and spin. Touches
give the held ID or palm, the other ID or surface, and speed in m/s, at most
20 times a second. IDs come from the area, with numbered tags for unnamed
objects. Turn measurements use turns.

The worker keeps each finished part before publishing. When a recording ends,
all its parts go in one commit to the public game repository's main branch
if a token was saved at the start. Recordings without a token and recordings
started by `?record` stay on this device, as do parts captured for the former
private destination. The download is a ZIP of kept parts.
