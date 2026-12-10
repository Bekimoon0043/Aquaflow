;;; aquaflow_tools.lsp -- AquaFlow AutoCAD plugin: the AF- layer standard
;;;
;;; Draw on AquaFlow's layers so a DWG imports into AquaFlow item for item.
;;; Needs aquaflow_items.lsp (the generated layer table) loaded first; the
;;; AquaFlow.bundle installer loads both at AutoCAD startup.
;;;
;;; Commands (AF, in aquaflow_easy.lsp, is the simple window that covers them all)
;;;   AFLAYERS   create the AquaFlow layers (site + item families; "All" adds all item layers)
;;;   AFITEM     pick a catalogue item from a list and place it (repeat points, Enter ends)
;;;   -AFITEM    the same from the command line (item key or AF- layer name)
;;;   AFCHANGE   change selected symbols into another catalogue item
;;;   AFBASIN    draw a basin outline            (AF-BASIN, closed)
;;;   AFISLAND   draw an island inside a basin   (AF-BASIN-ISLAND, closed)
;;;   AFDEPTH    draw a depth zone               (AF-DEPTH-<ZONE>, closed, depth stored)
;;;   AFLAND     draw a land surface             (AF-LAND-<SURFACE>, closed)
;;;   AFPIPE     draw a pipe                     (AF-PIPE-<TYPE>-DN<size>)
;;;   AFGUIDE    draw a guide line               (AF-GUIDE)
;;;   AFMEASURE  draw a measurement line         (AF-MEASURE)
;;;   AFCHECK    check the drawing before import and count every item
;;;   AFHELP     list the commands
;;;
;;; Script / batch API (works in accoreconsole):
;;;   (af:make-layers all)                       -> number of layers created
;;;   (af:place-item key-or-layer pt rot-deg tag) -> ename of the AF_FIXTURE block
;;;   (af:add-outline layer pts closed xdata)    -> ename of an LWPOLYLINE
;;;   (af:check)                                 -> number of problems (report printed)

(vl-load-com)

(if (not *af:items*)
  (progn
    (setq af:items-file (findfile "aquaflow_items.lsp"))
    (if af:items-file (load af:items-file)
      (princ "\nAquaFlow: aquaflow_items.lsp was not found. APPLOAD it (it sits beside aquaflow_tools.lsp)."))))

;;; ----------------------------------------------------------------- helpers --

(defun af:upper (s) (strcase (if s s "")))

(defun af:split (s ch / out i)
  (setq out '())
  (while (setq i (vl-string-search ch s))
    (setq out (cons (substr s 1 i) out)
          s (substr s (+ i 2))))
  (reverse (cons s out)))

(defun af:join (lst ch / out)
  (setq out "")
  (foreach x lst (setq out (if (= out "") x (strcat out ch x))))
  out)

;; layer name without an XREF prefix, upper case
(defun af:norm-layer (name / i)
  (setq name (af:upper name))
  (while (setq i (vl-string-search "|" name)) (setq name (substr name (+ i 2))))
  name)

(defun af:item-by-layer (layer) (assoc layer *af:items*))
(defun af:item-by-key (key / k)
  (setq k (strcase key T))
  (vl-some '(lambda (it) (if (= (cadr it) k) it)) *af:items*))
(defun af:site-layer (layer) (assoc layer *af:site-layers*))
(defun af:family-by-layer (layer)
  (vl-some '(lambda (f) (if (= (nth 3 f) layer) f)) *af:families*))
(defun af:family-by-code (code) (assoc code *af:families*))

;; What an AF- layer means: (item key code exact) | (site layer kind) | nil
(defun af:resolve-layer (layer / name parts n head r)
  (setq name (af:norm-layer layer))
  (if (wcmatch name "AF-*")
    (progn
      (setq parts (af:split name "-") n (length parts))
      (while (and (>= n 2) (not r))
        (setq head (af:join (af:take parts n) "-"))
        (cond
          ((af:site-layer head) (setq r (list 'site head (caddr (af:site-layer head)))))
          ((af:item-by-layer head)
           (setq r (list 'item (cadr (af:item-by-layer head)) (caddr (af:item-by-layer head)) T)))
          ((and (= n 2) (af:family-by-layer head))
           (setq r (list 'item (nth 4 (af:family-by-layer head)) (car (af:family-by-layer head)) nil))))
        (setq n (1- n)))
      r)))

(defun af:take (lst n / out)
  (repeat n (setq out (cons (car lst) out) lst (cdr lst)))
  (reverse out))

;; key, AF- layer name or label -> item record (layer key code label) or nil
(defun af:find-item (value / v r)
  (setq v (vl-string-trim " " (if value value "")))
  (cond
    ((= v "") nil)
    ((af:item-by-key v))
    ((and (setq r (af:resolve-layer v)) (eq (car r) 'item)) (af:item-by-key (cadr r)))
    ((vl-some '(lambda (it) (if (= (strcase (nth 3 it)) (strcase v)) it)) *af:items*))))

;; drawing units per metre (INSUNITS)
(defun af:units-per-metre (/ u)
  (setq u (getvar "INSUNITS"))
  (cond ((= u 1) 39.37007874) ((= u 2) 3.280839895) ((= u 4) 1000.0) ((= u 5) 100.0)
        ((= u 6) 1.0) ((= u 3) 0.000621371) ((= u 7) 0.001) ((= u 14) 10.0) (T 1.0)))

;; create a layer if it is missing; returns T when created
(defun af:ensure-layer (name color)
  (if (tblsearch "LAYER" name) nil
    (progn
      (entmake (list '(0 . "LAYER") '(100 . "AcDbSymbolTableRecord") '(100 . "AcDbLayerTableRecord")
                     (cons 2 name) '(70 . 0) (cons 62 color) '(6 . "Continuous")))
      T)))

(defun af:item-color (code / f) (if (setq f (af:family-by-code code)) (caddr f) 7))

(defun af:layer-color (layer / r s)
  (setq r (af:resolve-layer layer))
  (cond
    ((and r (eq (car r) 'site) (setq s (af:site-layer (cadr r)))) (cadr s))
    ((and r (eq (car r) 'item)) (af:item-color (caddr r)))
    (T 7)))

;;; ---------------------------------------------------------------- layers --

(defun af:make-layers (all / n)
  (setq n 0)
  (foreach s *af:site-layers* (if (af:ensure-layer (car s) (cadr s)) (setq n (1+ n))))
  (foreach f *af:families* (if (af:ensure-layer (nth 3 f) (caddr f)) (setq n (1+ n))))
  (if all
    (foreach it *af:items* (if (af:ensure-layer (car it) (af:item-color (caddr it))) (setq n (1+ n)))))
  n)

(defun c:AFLAYERS (/ ans n)
  (initget "Core All")
  (setq ans (getkword "\nCreate AquaFlow layers [Core/All items] <Core>: "))
  (setq n (af:make-layers (= ans "All")))
  (princ (strcat "\nAquaFlow: " (itoa n) " layer(s) created ("
                 (if (= ans "All") "site, families and every item" "site and item families")
                 "). Item layers are also created when you place an item with AFITEM."))
  (princ))

;;; ---------------------------------------------------------------- blocks --

;; AF_FIXTURE: 0.15 m circle + direction tick + TAG (visible) + AF_ITEM (invisible), in metres
(defun af:ensure-block ()
  (if (not (tblsearch "BLOCK" "AF_FIXTURE"))
    (progn
      (entmake '((0 . "BLOCK") (2 . "AF_FIXTURE") (70 . 2) (10 0.0 0.0 0.0) (8 . "0")))
      (entmake '((0 . "CIRCLE") (8 . "0") (62 . 0) (10 0.0 0.0 0.0) (40 . 0.15)))
      (entmake '((0 . "LINE") (8 . "0") (62 . 0) (10 0.0 0.0 0.0) (11 0.3 0.0 0.0)))
      (entmake '((0 . "ATTDEF") (8 . "0") (62 . 0) (10 0.2 0.1 0.0) (40 . 0.12) (1 . "")
                 (3 . "Tag") (2 . "TAG") (70 . 0)))
      (entmake '((0 . "ATTDEF") (8 . "0") (62 . 0) (10 0.2 -0.15 0.0) (40 . 0.08) (1 . "")
                 (3 . "AquaFlow item key") (2 . "AF_ITEM") (70 . 1)))
      (entmake '((0 . "ENDBLK")))))
  "AF_FIXTURE")

(defun af:offset (pt dx dy rot s)
  (list (+ (car pt) (* s (- (* dx (cos rot)) (* dy (sin rot)))))
        (+ (cadr pt) (* s (+ (* dx (sin rot)) (* dy (cos rot)))))
        (if (caddr pt) (caddr pt) 0.0)))

;; next free tag for a family code: NOZ-001, NOZ-002, ...
(defun af:next-tag (code / ss i e n best v pre)
  (setq best 0 pre (strcat code "-"))
  (if (setq ss (ssget "_X" '((0 . "INSERT") (2 . "AF_FIXTURE"))))
    (progn
      (setq i 0)
      (while (< i (sslength ss))
        (setq e (entnext (ssname ss i)))
        (while (and e (= (cdr (assoc 0 (entget e))) "ATTRIB"))
          (if (and (= (cdr (assoc 2 (entget e))) "TAG")
                   (wcmatch (setq v (cdr (assoc 1 (entget e)))) (strcat pre "#*"))
                   (setq n (atoi (substr v (1+ (strlen pre))))))
            (setq best (max best n)))
          (setq e (entnext e)))
        (setq i (1+ i)))))
  (strcat pre (af:pad3 (1+ best))))

(defun af:pad3 (n / s)
  (setq s (itoa n))
  (while (< (strlen s) 3) (setq s (strcat "0" s)))
  s)

;; place one item; pt in WCS, rot in degrees
(defun af:place-item (value pt rot tag / it layer s r)
  (if (not (setq it (af:find-item value)))
    (progn (princ (strcat "\nAquaFlow: unknown item " (vl-princ-to-string value))) nil)
    (progn
      (setq layer (car it) s (af:units-per-metre) r (* pi (/ (float rot) 180.0)))
      (af:ensure-layer layer (af:item-color (caddr it)))
      (af:ensure-block)
      (if (or (null tag) (= tag "")) (setq tag (af:next-tag (caddr it))))
      (entmake (list '(0 . "INSERT") '(66 . 1) '(2 . "AF_FIXTURE") (cons 8 layer)
                     (cons 10 pt) (cons 41 s) (cons 42 s) (cons 43 s) (cons 50 r)))
      (entmake (list '(0 . "ATTRIB") (cons 8 layer) (cons 10 (af:offset pt 0.2 0.1 r s))
                     (cons 40 (* 0.12 s)) (cons 1 tag) (cons 2 "TAG") '(70 . 0) (cons 50 r)))
      (entmake (list '(0 . "ATTRIB") (cons 8 layer) (cons 10 (af:offset pt 0.2 -0.15 r s))
                     (cons 40 (* 0.08 s)) (cons 1 (cadr it)) (cons 2 "AF_ITEM") '(70 . 1) (cons 50 r)))
      (entmake '((0 . "SEQEND")))
      (entlast))))

;;; ---------------------------------------------------------- item picker --

(setq *af:last-item* nil)

(defun af:dcl-file (/ f fn)
  (setq fn (vl-filename-mktemp "aquaflow" nil ".dcl"))
  (setq f (open fn "w"))
  (foreach line
    '("af_item : dialog { label = \"AquaFlow item\";"
      "  : popup_list { key = \"fam\"; label = \"Family\"; width = 50; }"
      "  : edit_box { key = \"find\"; label = \"Search all items\"; width = 50; }"
      "  : list_box { key = \"items\"; height = 22; width = 80; fixed_width_font = false; }"
      "  : text { key = \"info\"; width = 80; }"
      "  : edit_box { key = \"tag\"; label = \"Tag (empty = automatic)\"; width = 30; }"
      "  ok_cancel;"
      "}")
    (write-line line f))
  (close f)
  fn)

(defun af:items-for (code find / out)
  (setq find (strcase (vl-string-trim " " (if find find ""))))
  (foreach it *af:items*
    (if (if (/= find "")
          (or (wcmatch (strcase (nth 3 it)) (strcat "*" find "*"))
              (wcmatch (car it) (strcat "*" find "*")))
          (= (caddr it) code))
      (setq out (cons it out))))
  (reverse out))

;; dialog -> (item-record tag) or nil
(defun af:pick-item (title / dcl id fam famidx items sel tag res fill show)
  (setq dcl (af:dcl-file) id (load_dialog dcl))
  (if (not (new_dialog "af_item" id)) (progn (princ "\nAquaFlow: cannot open the item dialog.") nil)
    (progn
      (setq famidx (if *af:last-item*
                     (vl-position (af:family-by-code (caddr *af:last-item*)) *af:families*) 0))
      (setq fill
        (lambda (/ find)
          (setq find (get_tile "find"))
          (setq items (af:items-for (car (nth (atoi (get_tile "fam")) *af:families*)) find))
          (start_list "items")
          (foreach it items (add_list (strcat (nth 3 it) "    [" (cadr it) "]")))
          (end_list)
          (setq sel (if (and *af:last-item* (member *af:last-item* items))
                      (vl-position *af:last-item* items) 0))
          (set_tile "items" (itoa sel))
          (show)))
      (setq show
        (lambda (/ it)
          (set_tile "info" (if (setq it (nth sel items))
                             (strcat "Layer " (car it) "   key " (cadr it)) "No item matches."))))
      (start_list "fam")
      (foreach f *af:families* (add_list (strcat (cadr f) "  (" (car f) ")")))
      (end_list)
      (set_tile "fam" (itoa famidx))
      (set_tile "tag" "")
      (fill)
      (action_tile "fam" "(set_tile \"find\" \"\") (fill)")
      (action_tile "find" "(fill)")
      (action_tile "items" "(setq sel (atoi $value)) (show) (if (= $reason 4) (progn (setq tag (get_tile \"tag\")) (done_dialog 1)))")
      (action_tile "accept" "(setq tag (get_tile \"tag\")) (done_dialog 1)")
      (setq res (start_dialog))
      (unload_dialog id)
      (vl-file-delete dcl)
      (if (and (= res 1) (nth sel items))
        (progn (setq *af:last-item* (nth sel items)) (list (nth sel items) tag))))))

(defun af:ucs-angle-to-wcs (ang)
  (angle (trans '(0.0 0.0 0.0) 1 0) (trans (polar '(0.0 0.0 0.0) ang 1.0) 1 0)))

(defun af:place-loop (it tag / pt rot n e first)
  (setq n 0 first T)
  (princ (strcat "\nAquaFlow: placing " (nth 3 it) " on layer " (car it)))
  (while (setq pt (getpoint "\nItem position (Enter to finish): "))
    (setq rot (getangle pt "\nDirection <0>: "))
    (setq rot (if rot (af:ucs-angle-to-wcs rot) (af:ucs-angle-to-wcs 0.0)))
    (setq e (af:place-item (cadr it) (trans pt 1 0) (* 180.0 (/ rot pi)) (if first tag nil)))
    (setq first nil)
    (if e (setq n (1+ n))))
  (princ (strcat "\nAquaFlow: " (itoa n) " x " (cadr it) " placed."))
  n)

(defun c:AFITEM (/ r)
  (if (setq r (af:pick-item "AquaFlow item")) (af:place-loop (car r) (cadr r)))
  (princ))

(defun c:-AFITEM (/ v it)
  (setq v (getstring T (strcat "\nAquaFlow item key or AF- layer"
                               (if *af:last-item* (strcat " <" (cadr *af:last-item*) ">") "") ": ")))
  (if (and (= v "") *af:last-item*) (setq v (cadr *af:last-item*)))
  (if (setq it (af:find-item v))
    (progn (setq *af:last-item* it) (af:place-loop it nil))
    (princ (strcat "\nAquaFlow: no catalogue item \"" v "\". See AquaFlow-Layer-Standard.csv.")))
  (princ))

;; change selected symbols (blocks, circles, points) into another item
(defun c:AFCHANGE (/ ss r it i e ed a n)
  (princ "\nSelect AquaFlow symbols to change: ")
  (if (and (setq ss (ssget '((0 . "INSERT,CIRCLE,POINT"))))
           (setq r (af:pick-item "Change to")))
    (progn
      (setq it (car r) n 0)
      (af:ensure-layer (car it) (af:item-color (caddr it)))
      (setq i 0)
      (while (< i (sslength ss))
        (setq e (ssname ss i) ed (entget e))
        (entmod (subst (cons 8 (car it)) (assoc 8 ed) ed))
        (if (= (cdr (assoc 0 ed)) "INSERT")
          (progn
            (setq a (entnext e))
            (while (and a (= (cdr (assoc 0 (entget a))) "ATTRIB"))
              (setq ed (entget a))
              (setq ed (subst (cons 8 (car it)) (assoc 8 ed) ed))
              (if (= (cdr (assoc 2 ed)) "AF_ITEM") (setq ed (subst (cons 1 (cadr it)) (assoc 1 ed) ed)))
              (entmod ed)
              (setq a (entnext a)))
            (entupd e)))
        (setq n (1+ n) i (1+ i)))
      (princ (strcat "\nAquaFlow: " (itoa n) " symbol(s) are now " (cadr it) "."))))
  (princ))

;;; ------------------------------------------------------- outlines / lines --

;; xdata: list of "key=value" strings stored as AQUAFLOW XDATA (read by AquaFlow's importer)
(defun af:set-xdata (e strings / ed)
  (if (and e strings)
    (progn
      (if (not (tblsearch "APPID" "AQUAFLOW")) (regapp "AQUAFLOW"))
      (setq ed (entget e))
      (entmod (append ed (list (list -3 (cons "AQUAFLOW" (mapcar '(lambda (s) (cons 1000 s)) strings)))))))))

(defun af:add-outline (layer pts closed xdata / e)
  (af:ensure-layer layer (af:layer-color layer))
  (entmake (append (list '(0 . "LWPOLYLINE") '(100 . "AcDbEntity") (cons 8 layer)
                         '(100 . "AcDbPolyline") (cons 90 (length pts)) (cons 70 (if closed 1 0)))
                   (mapcar '(lambda (p) (cons 10 (list (car p) (cadr p)))) pts)))
  (setq e (entlast))
  (af:set-xdata e xdata)
  e)

;; run an AutoCAD drawing command on a layer; returns the new entity or nil
(defun af:draw-on (layer cmd prompt / old last e *error*)
  (defun *error* (msg)                       ; Esc: put the current layer back
    (if old (setvar "CLAYER" old))
    (if (not (wcmatch (strcase msg) "*CANCEL*,*QUIT*,*EXIT*")) (princ (strcat "\nAquaFlow: " msg)))
    (princ))
  (af:ensure-layer layer (af:layer-color layer))
  (setq old (getvar "CLAYER") last (entlast))
  (setvar "CLAYER" layer)
  (princ prompt)
  (command cmd)
  (while (> (getvar "CMDACTIVE") 0) (command pause))
  (setvar "CLAYER" old)
  (setq e (entlast))
  (if (not (equal e last)) e))

;; make a just-drawn polyline closed (basins, islands, depth zones and land must be closed)
(defun af:close (e / ed)
  (if (and e (= (cdr (assoc 0 (setq ed (entget e)))) "LWPOLYLINE")
           (= 0 (logand 1 (cdr (assoc 70 ed)))))
    (progn (entmod (subst (cons 70 (logior 1 (cdr (assoc 70 ed)))) (assoc 70 ed) ed))
           (princ "\nAquaFlow: the outline was closed for you."))))

(defun c:AFBASIN (/ e)
  (setq e (af:draw-on "AF-BASIN" "_.PLINE" "\nDraw the basin outline (use arcs freely; it is closed for you)."))
  (af:close e) (princ))

(defun c:AFISLAND (/ e)
  (setq e (af:draw-on "AF-BASIN-ISLAND" "_.PLINE" "\nDraw the island inside its basin."))
  (af:close e) (princ))

(defun af:depth-default (zone)
  (cdr (assoc zone '(("SHALLOW" . 0.3) ("MEDIUM" . 0.8) ("DEEP" . 1.5) ("DISPLAY" . 0.2)))))

(defun c:AFDEPTH (/ zone d e)
  (initget "Shallow Medium Deep Display")
  (setq zone (strcase (cond ((getkword "\nDepth zone [Shallow/Medium/Deep/Display] <Deep>: ")) ("Deep"))))
  (setq d (getreal (strcat "\nWater depth in metres <" (rtos (af:depth-default zone) 2 2) ">: ")))
  (if (not d) (setq d (af:depth-default zone)))
  (setq e (af:draw-on (strcat "AF-DEPTH-" zone) "_.PLINE" "\nDraw the depth zone outline."))
  (af:close e)
  (af:set-xdata e (list "kind=depth" (strcat "zone=" (strcase zone T)) (strcat "depth=" (rtos d 2 3))))
  (princ))

(defun c:AFLAND (/ s e)
  (initget "Grass Paving Soil Rock Sand Audience")
  (setq s (strcase (cond ((getkword "\nLand surface [Grass/Paving/Soil/Rock/Sand/Audience] <Grass>: ")) ("Grass"))))
  (setq e (af:draw-on (strcat "AF-LAND-" s) "_.PLINE" "\nDraw the land surface outline."))
  (af:close e) (princ))

(defun c:AFPIPE (/ ty dn layer)
  (initget "Supply Return Drain Chemical Air")
  (setq ty (strcase (cond ((getkword "\nPipe [Supply/Return/Drain/Chemical/Air] <Supply>: ")) ("Supply"))))
  (initget 6)
  (setq dn (getint (strcat "\nPipe size DN (" (af:join (mapcar 'itoa *af:pipe-sizes*) ", ") ") <50>: ")))
  (if (not dn) (setq dn 50))
  (setq layer (strcat "AF-PIPE-" ty "-DN" (itoa dn)))
  (af:draw-on layer "_.PLINE" (strcat "\nDraw the pipe on " layer "."))
  (princ))

(defun c:AFGUIDE () (af:draw-on "AF-GUIDE" "_.PLINE" "\nDraw the guide line.") (princ))
(defun c:AFMEASURE () (af:draw-on "AF-MEASURE" "_.LINE" "\nDraw the measurement (two points).") (princ))

;;; ----------------------------------------------------------------- check --

(defun af:attribs (e / a out)
  (setq a (entnext e))
  (while (and a (= (cdr (assoc 0 (entget a))) "ATTRIB"))
    (setq out (cons (cons (strcase (cdr (assoc 2 (entget a)))) (cdr (assoc 1 (entget a)))) out))
    (setq a (entnext a)))
  out)

(defun af:count (key alist / c)
  (if (setq c (assoc key alist)) (subst (cons key (1+ (cdr c))) c alist) (cons (cons key 1) alist)))

(defun af:check (/ ss i e ed ty layer r items site problems unknown attr it closed u)
  (setq ss (ssget "_X" '((410 . "Model"))) i 0)
  (if (= 0 (getvar "INSUNITS"))
    (setq problems (cons "INSUNITS is 0 (unitless): set UNITS to millimetres or metres before import." problems)))
  (while (and ss (< i (sslength ss)))
    (setq e (ssname ss i) ed (entget e) ty (cdr (assoc 0 ed)) layer (af:norm-layer (cdr (assoc 8 ed))))
    (if (wcmatch layer "AF-*")
      (if (not (setq r (af:resolve-layer layer)))
        (if (not (member layer unknown)) (setq unknown (cons layer unknown)))
        (cond
          ((eq (car r) 'item)
           (if (member ty '("INSERT" "CIRCLE" "POINT"))
             (progn
               (setq items (af:count (cadr r) items))
               (if (and (= ty "INSERT") (nth 3 r)            ; exact item layer
                        (setq attr (cdr (assoc "AF_ITEM" (af:attribs e))))
                        (setq it (af:find-item attr))
                        (/= (cadr it) (cadr r)))
                 (setq problems (cons (strcat "Block " (cdr (assoc 5 ed)) " is on " layer " but its AF_ITEM says "
                                              attr " (the layer wins on import; use AFCHANGE).") problems))))
             (if (not (member ty '("TEXT" "MTEXT" "ATTRIB" "HATCH" "DIMENSION" "LEADER" "MULTILEADER")))
               (setq problems (cons (strcat ty " " (cdr (assoc 5 ed)) " on item layer " layer
                                            " is not imported as an item (use a block, circle or point).") problems)))))
          ((eq (car r) 'site)
           (setq site (af:count (caddr r) site))
           (setq closed (cond ((= ty "LWPOLYLINE") (= 1 (logand 1 (cdr (assoc 70 ed)))))
                              ((= ty "POLYLINE") (= 1 (logand 1 (cdr (assoc 70 ed)))))
                              ((member ty '("CIRCLE" "ELLIPSE" "HATCH" "SPLINE")) T)
                              (T nil)))
           (if (and (member (caddr r) '("basin" "island" "depth" "land")) (not closed)
                    (not (member ty '("TEXT" "MTEXT"))))
             (setq problems (cons (strcat ty " " (cdr (assoc 5 ed)) " on " layer
                                          " is open: AquaFlow needs a closed outline here.") problems)))))))
    (setq i (1+ i)))
  (foreach l unknown (setq problems (cons (strcat "Layer " l " is not in the AquaFlow layer standard (typo?).") problems)))
  (setq u (getvar "INSUNITS"))
  (princ "\n===== AquaFlow drawing check =====")
  (princ (strcat "\nUnits: INSUNITS=" (itoa u)))
  (princ "\nSite elements:")
  (if site (foreach s (reverse site) (princ (strcat "\n  " (car s) ": " (itoa (cdr s))))) (princ " none"))
  (princ "\nItems:")
  (if items
    (foreach c (vl-sort items '(lambda (a b) (< (car a) (car b))))
      (princ (strcat "\n  " (itoa (cdr c)) " x " (car c))))
    (princ " none"))
  (princ (strcat "\nProblems: " (itoa (length problems))))
  (foreach p (reverse problems) (princ (strcat "\n  - " p)))
  (princ "\n==================================")
  (length problems))

(defun c:AFCHECK () (af:check) (princ))

(defun c:AFHELP ()
  (princ (strcat
    "\nType AF for the AquaFlow window: it does everything, step by step."
    "\n\nSingle commands (layer standard v" (itoa *af:version*) ", " (itoa (length *af:items*)) " items)"
    "\n  AFLAYERS  create layers       AFITEM / -AFITEM  place items     AFCHANGE  change items"
    "\n  AFBASIN   basin outline       AFISLAND  island                  AFDEPTH   depth zone"
    "\n  AFLAND    land surface        AFPIPE    pipe (type + DN)        AFGUIDE   guide line"
    "\n  AFMEASURE measurement         AFCHECK   check before import     AQFEXPORT JSON export"))
  (princ))

(princ)
