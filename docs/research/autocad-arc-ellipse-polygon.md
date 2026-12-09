# AutoCAD ARC, ELLIPSE and POLYGON: how they measure, and how AquaFlow follows them

Written for: anyone drawing basins in the Site & Basin Designer, and developers changing
`aquaflow/frontend/src/engineering/drafting/shapeDraft.js`.

**Sources:** Autodesk help, AutoCAD LT 2025:
[ARC](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-30ECFD30-A1D6-4D60-9DD1-B487603F6772.htm),
[ELLIPSE](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-45F9C588-2BA9-414D-8AFD-FB6B448BF273.htm),
[POLYGON](https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-E5CD464D-C0DC-4464-BFDF-50C4ABEC8B91.htm),
plus the Autodesk blog post [Mastering the AutoCAD Arc Command](https://www.autodesk.com/blogs/autocad/mastering-autocad-arc-command/).
Where Autodesk says nothing, this page says so and gives the rule AquaFlow uses.

## Conventions in AquaFlow

- Plan metres. Plan *y* runs **down** the screen.
- Angles are degrees, counter-clockwise **on screen** from +x. 90° points up the screen.
- "Counter-clockwise" (CCW) always means as you see it on screen, the same as in AutoCAD.
- You can type points as `x,y` (absolute), `@dx,dy` (relative), `5<30` (length at an angle)
  or `5` (a distance along the cursor direction).

## ARC: 11 methods

| Method (ribbon name) | You give | AutoCAD rule |
|---|---|---|
| 3-Point | start, a point on the arc, end | Passes through all three points. CW or CCW follows the points. |
| Start, Center, End | start, centre, end | CCW from the start to the **ray** from the centre through the end point. The arc does not have to pass through that end point. The radius is centre to start. |
| Start, Center, Angle | start, centre, included angle | CCW for a positive angle, CW for a negative one. |
| Start, Center, Length | start, centre, **chord** length | "Length" is the chord (straight distance from start to end), not the arc length. Positive gives the minor arc, negative gives the major arc, both CCW. A chord longer than the diameter is an error. |
| Start, End, Angle | start, end, included angle | The centre follows from the chord and the angle: radius = chord ÷ (2·sin(angle/2)). Positive is CCW, negative CW. |
| Start, End, Direction | start, end, tangent direction | The direction is the arc's tangent **at the start point**. The arc can be minor or major, CW or CCW. |
| Start, End, Radius | start, end, radius | Positive radius gives the minor arc CCW from start to end. Negative gives the major arc. A radius smaller than half the chord is an error. |
| Start, End, Center | start, end, centre | Same as Start, Center, End. The end point sets the end ray only. |
| Center, Start, End / Angle / Length | centre first, then as above | Same rules as the Start, Center methods. |
| Continue | Enter at the first prompt | Starts at the end of the last line or arc and leaves tangent to it. |

**Ctrl:** AutoCAD draws arcs CCW by default; holding Ctrl while dragging draws them CW.
AquaFlow reads Ctrl on the click that finishes the arc, and the preview follows it.

**Command line, as in AutoCAD:**
`Specify start point of arc or [Center]` → `Specify second point of arc or [Center/End]` →
- point: `Specify end point of arc` (3-Point)
- `C`: `Specify center point` → `Specify end point of arc (hold Ctrl to switch direction) or [Angle/chord Length]`
- `E`: `Specify end point` → `Specify center point of arc (hold Ctrl…) or [Angle/Direction/Radius]`

**Measurements reported:** radius, included angle and direction, arc length (r·θ), chord,
and centre. When the arc is a basin outline, it is closed by its chord, and the area of the
circular segment is reported: r²/2·(θ − sin θ).

## ELLIPSE: Axis-End, Center, Rotation, Elliptical Arc

| Method | You give | Rule |
|---|---|---|
| Axis, End (AutoCAD's default) | both ends of one axis, then the distance to the other axis | The first axis can be the major or the minor axis. The distance is measured from the midpoint of the first axis, so it is the other **semi**-axis. |
| Center | centre, end of the first axis, distance to the other axis | Same, measured from the centre. |
| Rotation (instead of the distance) | an angle from 0 to 89.4° | A circle turned about the first axis: other semi-axis = first semi-axis × cos(angle). 0° gives a circle. AutoCAD rejects values from 89.4° to 90.6°. |
| Elliptical Arc | the ellipse as above, then a start and an end angle | See below. |

**Elliptical arc angles.** In **Angle** mode an angle is the true polar angle of the end point.
In **Parameter** mode it is the *u* of p(u) = c + a·cos(u) + b·sin(u), as the help gives it.
Converting: u = atan2(a·sin φ, b·cos φ). **Included angle** is measured from the start angle.

*Not stated by Autodesk, and decided for AquaFlow:*
- Angles are measured CCW from the **first axis**, from the centre toward the first axis
  endpoint you picked.
- The arc runs CCW from start to end.
- A negative included angle runs CW.

**Measurements reported:** major × minor size, area πab, and perimeter. The perimeter uses
Ramanujan's second approximation, π(a+b)(1 + 3h/(10 + √(4 − 3h))) with h = ((a−b)/(a+b))².
Its error is far below a millimetre at fountain sizes. An elliptical arc also reports its arc
length, integrated numerically (Simpson's rule, 1,024 steps), and its chord. When closed by
the chord it reports the segment area (ab/2)(Δ − sin Δ).

**Basin outlines:** a level ellipse (axes along plan x and y) becomes an exact `ellipse` basin
(pool type *Elliptical*), not a 72-sided polygon, so its area and perimeter stay exact. A
tilted ellipse becomes a freeform outline of 72 points.

## POLYGON: Center (inscribed or circumscribed) and Edge

`Enter number of sides <6>` (3 to 1024) → `Specify center of polygon or [Edge]` →
`Enter an option [Inscribed in circle/Circumscribed about circle] <I>` → radius.

- **Inscribed:** the radius is the circle through every vertex (centre to vertex).
- **Circumscribed:** the radius is the apothem (centre to the middle of each side).
- **Picked radius:** sets both the size and the rotation.
- **Typed radius:** AutoCAD draws the bottom edge level, at the snap rotation angle (0° here).
  To set a rotation, type it as a polar value, for example `2<90`.
- **Edge:** the two endpoints of one side. *Autodesk does not say which side the polygon goes.*
  AquaFlow builds it CCW from the first point to the second, so it lies to the left of that
  edge: an edge drawn left to right puts the polygon above it.

**Measurements reported** (computed from the exact side length, not from rounded vertices):

| Quantity | Formula |
|---|---|
| Side s | |
| Circumradius R | s / (2·sin(π/n)) |
| Apothem | s / (2·tan(π/n)) |
| Perimeter | n·s |
| Area | n·s·apothem / 2 |

## Where to find it in AquaFlow

- **Command line:** type `A`, `EL` or `POL` and answer the prompts. The options in brackets
  are clickable chips.
- **Sidebar:** in the shape grid, use the **AutoCAD method…** list. It answers the options for
  you, so you only give points and values.
- **Ctrl+K palette:** search for entries such as "Arc: Start, End, Radius".
- **Live preview:** shows the radius and angle (or the size) of what the next click will make.

## Tests

- `engineering/drafting/__tests__/autocadMethods.test.js`: every method, with hand-computed
  values.
- `components/panels/designer/__tests__/PoolGeometryDesigner.autocadMethods.test.js`: the
  designer end to end.
