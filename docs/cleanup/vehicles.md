# Vehicles: what is replaced

- [x] `CAR_SIT` and the old `SeatPose` (src/game/avatar/pose.ts), with the in-car legs, knees and back worked by eye in `avatar.update` | replaced by `SIT_OF` (src/game/garage/seats.ts), measured from each vehicle's model, and `sitDown` / `handsAtWheel` / `packsAway` (src/game/avatar/seated.ts) | this commit | grep `CAR_SIT`
