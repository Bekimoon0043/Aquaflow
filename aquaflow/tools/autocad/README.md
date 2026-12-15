# AquaFlow AutoCAD plugin and layer standard

Draw a fountain in AutoCAD on AquaFlow's **AF- layers** and AquaFlow imports the DWG
item for item: every basin, island, depth zone, land surface, pipe, guide line and every
one of the catalogue items (nozzles, lights, lasers, pumps, valves, fog, flame, pyro …)
comes in as the exact AquaFlow item, with no mapping step.

## The simple way: type `AF`

1. Open any drawing in AutoCAD (a new one or your own).
2. Type `AF` and press Enter. A window opens. After each step it comes back.
3. **Already drawn?** Press *CLICK IT AND SAY WHAT IT IS*, click a line or symbol, choose which others belong
   with it (connected, the same looking ones, the whole layer) and say what it is: basin, depth, land, pipe or any item.
4. **Basin:** press Rectangle, Circle or Free shape and type the size in metres.
5. **Items:** choose *One by one*, *In a circle* or *In a line*, then press Nozzle, 1D / 2D / 3D nozzle,
   Light, Pump … and click where they go. *All other items* has every other catalogue item.
6. Press **SEND TO AQUAFLOW**. AquaFlow opens and shows what is in the drawing. Press **Import**.

No template and no layer names are needed. In a drawing you
already have, the AquaFlow items and outlines stay tied to your own symbols and lines: when you
move, turn, copy or delete them, or change the pool lines, Send does the same to the AquaFlow objects.
Changed something? Type `AF`, send again, and choose *Update my design*: the same items are moved,
nothing is doubled, and control settings stay. The sent file is kept in `Documents\AquaFlow Drawings`.

Step by step with pictures: the two PDFs in `docs/autocad-plugin-guide/`.

Sending needs AquaFlow Studio 1.2.106 or later. With an older version, use Import CAD and pick
that file.

| File | What it is |
|---|---|
| `install-autocad-plugin.cmd` | Installs the plugin for the current Windows user (run it once) |
| `aquaflow_easy.lsp` | `AF`, the window with all steps |
| `aquaflow_assign.lsp` | *Click it and say what it is*: similar and connected objects, links to the user's own objects |
| `aquaflow_tools.lsp` | The single plugin commands (AFLAYERS, AFITEM, AFCHECK, …) |
| `aquaflow_items.lsp` | The layer table the plugin uses (generated) |
| `aquaflow_export.lsp` | `AQFEXPORT`, the JSON block export (see the end of this page) |
| `PackageContents.xml` | AutoCAD Autoloader manifest |
| `AquaFlow-Template.dwg` / `.dwt` | Start drawing: millimetres, site + family layers, the `AF_FIXTURE` block |
| `AquaFlow-Template-AllLayers.dwg` | The same with one layer for every catalogue item |
| `AquaFlow-Example.dwg` / `.dxf` | A small fountain drawn with the plugin, ready to import |
| `AquaFlow-Layer-Standard.csv` | Every layer name (open in Excel) |
| `aquaflow-layer-standard.json` | The same, machine-readable |
| `build_templates.py` | Rebuilds the template and example drawings with AutoCAD's console |

The full layer list with explanations is in [docs/AQUAFLOW-CAD-LAYERS.md](../../docs/AQUAFLOW-CAD-LAYERS.md).

## Install

1. Double-click `install-autocad-plugin.cmd` (or run it from a command prompt).
   It copies the plugin to `%APPDATA%\Autodesk\ApplicationPlugins\AquaFlow.bundle`.
2. Restart AutoCAD. It asks whether to load the AquaFlow files (*Unsigned Executable File*),
   because the plugin has no paid publisher signature. Check that the location shown is
   `…\ApplicationPlugins\AquaFlow.bundle\Contents`, then choose **Always Load**. It asks
   again after a plugin update.
3. Type `AF` and press Enter.

Remove it with `install-autocad-plugin.cmd /uninstall`.

Without installing: `APPLOAD` `aquaflow_items.lsp` first, then `aquaflow_tools.lsp`, `aquaflow_easy.lsp` and `aquaflow_assign.lsp`.

## Single commands

`AF` covers all of these. They are for people who prefer the command line.

| Command | Does |
|---|---|
| `AFLAYERS` | Creates the AquaFlow layers. **Core** = site layers and one layer per item family; **All** adds a layer for every catalogue item. |
| `AFITEM` | Opens a list of all catalogue items (choose a family, or search). Click positions to place the item; Enter ends. Each item is an `AF_FIXTURE` block on the item's own layer, with an automatic tag (`NOZ-001`, `LGT-001`, …) and the item key in the hidden attribute `AF_ITEM`. Sized for the drawing units. |
| `-AFITEM` | The same at the command line: type the item key (`nozzle_geyser`) or its layer (`AF-NOZ-GEYSER`). |
| `AFCHANGE` | Select symbols and pick another item: moves them to its layer and updates `AF_ITEM`. |
| `AFBASIN` | Draws a basin outline on `AF-BASIN` (closed for you). |
| `AFISLAND` | Draws an island on `AF-BASIN-ISLAND`. |
| `AFDEPTH` | Draws a depth zone (Shallow / Medium / Deep / Display) and stores the water depth you type. |
| `AFLAND` | Draws a land surface (Grass / Paving / Soil / Rock / Sand / Audience). |
| `AFPIPE` | Draws a pipe; asks the type (Supply / Return / Drain / Chemical / Air) and the DN size, and uses the layer `AF-PIPE-<TYPE>-DN<size>`. |
| `AFGUIDE` | Draws a guide line (`AF-GUIDE`) for AquaFlow's array tools. |
| `AFMEASURE` | Draws a measurement line (`AF-MEASURE`). |
| `AFCHECK` | Checks the drawing before import: counts every item and site element, and lists problems (open outlines, unknown AF- layers, objects AquaFlow will not read, a symbol whose `AF_ITEM` disagrees with its layer, missing units). |
| `AQFEXPORT` | Writes the drawing's blocks to an AquaFlow `.json` file (see below). |

## Drawing without the plugin

The plugin is a convenience. Any drawing works if it uses the layer names:

- A **block, circle or point** on an item layer is that item, at the insertion point or
  centre. Block rotation is kept. `AF-NOZ-GEYSER` is the geyser nozzle; `AF-NOZ` alone is
  the nozzle family's default item.
- **Closed polylines** (arcs allowed), circles and ellipses on `AF-BASIN` are basins;
  closed outlines on `AF-BASIN-ISLAND` are islands.
- Closed outlines on `AF-DEPTH-<ZONE>` are depth zones; closed outlines or hatches on
  `AF-LAND-<SURFACE>` are land surfaces.
- Lines, arcs and polylines on `AF-PIPE-<TYPE>[-DN<size>]` are pipes; on `AF-GUIDE`, guide lines.
- Text belongs on `AF-TEXT` (it shows on the drawing underlay in AquaFlow).
- Anything after the name separated by `-` is a free note (`AF-NOZ-GEYSER-RING1`), and
  XREF prefixes (`SITE|AF-NOZ-GEYSER`) are ignored.
- Set the drawing units (`UNITS`, Insertion scale) to millimetres or metres.

## Import into AquaFlow

In AquaFlow's designer click **IMPORT AUTOCAD DWG / DXF** and pick the `.dwg` (AutoCAD
on this PC converts it) or a `.dxf`. A drawing made only with AF- layers shows a short list
of what you get (**Show details** opens the full review); press **Import**.

## Regenerating

The layer names come from AquaFlow's catalogue. After the catalogue changes, run in
`aquaflow/frontend`:

```
npx vite-node --root . scripts/build-cad-layer-standard.mjs
```

It rewrites `aquaflow_items.lsp`, the CSV / JSON lists, `docs/AQUAFLOW-CAD-LAYERS.md` and
the backend table; a test fails while they are out of date. Then run
`python tools/autocad/build_templates.py` to rebuild the drawings, and
`install-autocad-plugin.cmd` again.

---

## AQFEXPORT: JSON block export (AF-CAD-019)

`aquaflow_export.lsp` adds the **AQFEXPORT** command. It writes every model-space block
reference in the open drawing to a small JSON file that AquaFlow imports like a DXF. It
is useful for block-heavy drawings where the blocks carry the information.

1. Open the drawing and run `AQFEXPORT`.
2. Choose where to save the file. The default is `<drawing>.aqf.json` next to the DWG.
3. Import the JSON in AquaFlow like a drawing.

For batch jobs, call `(aqf:export "C:/out/site.aqf.json")`. It returns the number of
blocks written, or `nil` if the file could not be opened.

| Field | Source |
|---|---|
| `handle` | entity handle (group 5), stable across saves, used by the re-import diff |
| `name` | block name (group 2), e.g. `*U12` for a dynamic block |
| `effective_name` | `vla-get-EffectiveName`, the real name behind anonymous dynamic blocks |
| `layer` | layer (group 8) |
| `insertion` | insertion point converted OCS → WCS with `trans` |
| `rotation_deg` | rotation (group 50) in degrees |
| `scale` | X/Y/Z scale (groups 41–43) |
| `extrusion` | normal (group 210); a value other than `[0,0,1]` means mirrored or tilted |
| `attribs` | every attached ATTRIB, `TAG → value` (including `AF_ITEM`) |
| `xdata_aquaflow` | the raw `AQUAFLOW` XDATA strings |

Limits: only top-level model-space block references are exported (use DWG/DXF import for
outlines, pipes and nested blocks); constant attributes are not exported; non-ASCII text is
written as `\uXXXX`.
