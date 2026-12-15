;;; aquaflow_easy.lsp -- AF: one window for everything
;;;
;;; Type AF in any drawing. The window: use what is already drawn, basin, items, optional
;;; extras, Send to AquaFlow. No template, layer name or other command is needed: sizes are typed
;;; in metres whatever the drawing unit is, and every object goes on its AF- layer.
;;; The user's own objects are never changed: "click it and say what it is"
;;; (aquaflow_assign.lsp) adds AquaFlow objects on top of them.
;;;
;;; Needs aquaflow_items.lsp and aquaflow_tools.lsp (before this file) and aquaflow_assign.lsp.

(vl-load-com)

(setq *af:how* "one")        ; how items are placed: one / ring / line
(setq *af:made* nil)         ; newest first: the objects each step made (Undo button)
(setq *af:memory* nil)       ; last values typed in each form
(setq *af:pos* nil)          ; window position
(if (not *af:app-exe*)       ; a test may point this at another program
  (setq *af:app-exe*
    (strcat (cond ((getenv "LOCALAPPDATA")) (T "")) "\\Programs\\AquaFlow Studio\\AquaFlow Studio.exe")))

;; (label INSUNITS)
(setq *af:units* '(("millimetres" 4) ("centimetres" 5) ("metres" 6) ("inches" 1) ("feet" 2)))

;;; --------------------------------------------------------------- dialogs --

(defun af:dcl-write (lines / fn f)
  (setq fn (vl-filename-mktemp "aquaflow" nil ".dcl") f (open fn "w"))
  (foreach line lines (write-line line f))
  (close f)
  fn)

(defun af:parse-number (s / n)
  (setq s (vl-string-trim " " (vl-string-translate "," "." s)))
  (if (setq n (distof s 2)) (if (> n 0.0) n)))

(defun af:fill-list (key items index)
  (start_list key)
  (foreach i items (add_list i))
  (end_list)
  (set_tile key (itoa index)))

;; A small form. fields: (key label kind default options)
;;   kind "num"  a number above zero        -> real
;;        "int"  a whole number, 1 to 500   -> integer
;;        "list" a choice from options      -> index
;; Returns ((key . value) ...) or nil when cancelled.
(defun af:form (title fields / dcl id res out lines old)
  (setq old (cdr (assoc title *af:memory*)))
  (setq lines (list (strcat "af_form : dialog { label = \"" title "\";")))
  (foreach f fields
    (setq lines (cons (strcat (if (= (caddr f) "list") "  : popup_list" "  : edit_box")
                              " { key = \"" (car f) "\"; label = \"" (cadr f) "\"; "
                              (if (= (caddr f) "list") "width = 46; }" "edit_width = 10; }")) lines)))
  (setq lines (append (reverse lines) '("  errtile;" "  ok_cancel;" "}")))
  (setq dcl (af:dcl-write lines) id (load_dialog dcl))
  (if (new_dialog "af_form" id)
    (progn
      (foreach f fields
        (if (= (caddr f) "list")
          (af:fill-list (car f) (nth 4 f) (cond ((cdr (assoc (car f) old))) ((nth 3 f))))
          (set_tile (car f) (cond ((cdr (assoc (car f) old))
                                   (if (= (caddr f) "int") (itoa (cdr (assoc (car f) old)))
                                     (af:short (cdr (assoc (car f) old)))))
                                  ((nth 3 f))))))
      (action_tile "accept" "(af:form-accept)")
      (setq res (start_dialog))))
  (unload_dialog id)
  (vl-file-delete dcl)
  (if (= res 1)
    (progn
      (setq *af:memory* (cons (cons title out) (vl-remove (assoc title *af:memory*) *af:memory*)))
      out)))

;; runs inside af:form (reads fields, writes out)
(defun af:form-accept (/ bad v n)
  (setq out nil)
  (foreach f fields
    (if (not bad)
      (progn
        (setq v (get_tile (car f)))
        (cond
          ((= (caddr f) "list") (setq out (cons (cons (car f) (atoi v)) out)))
          ((not (setq n (af:parse-number v)))
           (setq bad f) (set_tile "error" (strcat "Type a number for: " (cadr f))))
          ((= (caddr f) "int")
           (if (and (= n (fix n)) (<= n 500))
             (setq out (cons (cons (car f) (fix n)) out))
             (progn (setq bad f) (set_tile "error" "Type a whole number from 1 to 500."))))
          (T (setq out (cons (cons (car f) n) out)))))))
  (if bad (mode_tile (car bad) 2) (done_dialog 1)))

(defun af:val (key form) (cdr (assoc key form)))

;; 12.0 -> "12", 12.5 -> "12.5"
(defun af:short (n / s)
  (setq s (rtos n 2 2))
  (if (vl-string-search "." s)
    (setq s (vl-string-right-trim "." (vl-string-right-trim "0" s))))
  s)

(setq *af:last-group* nil)

;; Choose what something is. grp: the group shown first (see *af:groups*); site: also offer
;; areas, pipes and lines (*af:site-picks*). Returns (layer key code label group type) or nil.
(defun af:choose (grp site / dcl id groups all types items sel res)
  (setq groups (append (if site *af:site-groups*) *af:groups*)
        all (append (if site *af:site-picks*) *af:items*))
  (if (not (assoc grp groups)) (setq grp (if (assoc *af:last-group* groups) *af:last-group* (car (car groups)))))
  (setq dcl (af:dcl-write
    (cons (strcat "af_choose : dialog { label = \"" (if site "What is it?" "Choose an AquaFlow item") "\";")
      '("  : popup_list { key = \"grp\"; label = \"Kind\"; width = 60; }"
        "  : popup_list { key = \"typ\"; label = \"Type\"; width = 60; }"
        "  : row {"
        "    : edit_box { key = \"find\"; label = \"Search everything\"; edit_width = 30; }"
        "    : button { key = \"go\"; label = \"Find\"; fixed_width = true; }"
        "  }"
        "  : list_box { key = \"items\"; height = 20; width = 76; }"
        "  errtile;"
        "  ok_cancel;"
        "}"))))
  (setq id (load_dialog dcl))
  (if (new_dialog "af_choose" id)
    (progn
      (af:fill-list "grp" (mapcar 'cadr groups) (vl-position (assoc grp groups) groups))
      (af:choose-types)
      (action_tile "grp" "(setq grp (car (nth (atoi $value) groups))) (set_tile \"find\" \"\") (af:choose-types)")
      (action_tile "typ" "(set_tile \"find\" \"\") (af:choose-fill)")
      (action_tile "find" "(af:choose-fill)")
      (action_tile "go" "(af:choose-fill)")
      (action_tile "items" "(setq sel (atoi $value)) (if (= $reason 4) (done_dialog 1))")
      (action_tile "accept" "(if (nth sel items) (done_dialog 1))")
      (setq res (start_dialog))))
  (unload_dialog id)
  (vl-file-delete dcl)
  (if (= res 1) (progn (setq *af:last-group* grp) (setq *af:last-item* (nth sel items)))))

;; these two run inside af:choose
(defun af:choose-types ()
  (setq types nil)
  (foreach it all
    (if (and (= (nth 4 it) grp) (not (member (nth 5 it) types))) (setq types (cons (nth 5 it) types))))
  (setq types (reverse types))
  (af:fill-list "typ" (if (cdr types) (cons "All types" types) '("All types")) 0)
  (mode_tile "typ" (if (cdr types) 0 1))
  (af:choose-fill))

(defun af:choose-fill (/ words typ)
  (setq words (vl-remove "" (af:split (vl-string-trim " " (strcase (get_tile "find"))) " "))
        typ (atoi (get_tile "typ")))
  (setq items
    (vl-remove-if-not
      '(lambda (it)
         (if words                                  ; a search looks in every kind
           (vl-every '(lambda (w) (vl-string-search w
                                    (strcase (strcat (nth 3 it) " " (car it) " " (nth 5 it) " " (cadr (assoc (nth 4 it) groups))))))
                     words)
           (and (= (nth 4 it) grp) (or (= typ 0) (= (nth 5 it) (nth (1- typ) types))))))
      all))
  (setq sel (cond ((vl-position *af:last-item* items)) (0)))
  (af:fill-list "items"
    (mapcar '(lambda (it) (if words (strcat (nth 3 it) "   [" (cadr (assoc (nth 4 it) groups)) "]") (nth 3 it))) items) sel)
  (set_tile "error" (if items "" "Nothing found. Try a shorter word.")))

;;; ------------------------------------------------------- drawing helpers --

(defun af:model-empty () (null (ssget "_X" '((410 . "Model")))))

(defun af:unit-index (/ u)
  (setq u (getvar "INSUNITS"))
  (vl-position (vl-some '(lambda (x) (if (= (cadr x) u) x)) *af:units*) *af:units*))

(defun af:metres (n) (* n (af:units-per-metre)))

;; A step that cannot show its own prompt at the cursor is explained once per drawing.
;; (Many AutoCAD set-ups hide the command line, so a printed prompt is never seen.)
(defun af:hint (msg)
  (if (not (member msg *af:hints*)) (progn (setq *af:hints* (cons msg *af:hints*)) (alert msg))))

(defun af:remember (enames) (if enames (setq *af:made* (cons enames *af:made*))))

;; centre point in the UCS: 0,0 in an empty drawing (no click needed), else the user clicks
(defun af:ask-centre (what)
  (if (af:model-empty) '(0.0 0.0 0.0)
    (getpoint (strcat "\nClick the CENTRE of the " what ": "))))

(defun af:make-rectangle (layer c w l xdata / x y)
  (setq x (/ (af:metres w) 2.0) y (/ (af:metres l) 2.0))
  (af:add-outline layer
    (mapcar '(lambda (d) (trans (list (+ (car c) (car d)) (+ (cadr c) (cadr d)) 0.0) 1 0))
            (list (list (- x) (- y)) (list x (- y)) (list x y) (list (- x) y)))
    T xdata))

(defun af:make-circle (layer c dia xdata / e)
  (af:ensure-layer layer (af:layer-color layer))
  (entmake (list '(0 . "CIRCLE") (cons 8 layer) (cons 10 (trans c 1 0)) (cons 40 (/ (af:metres dia) 2.0))))
  (setq e (entlast))
  (af:set-xdata e xdata)
  e)

;; a round area as an outline of 72 short sides: AquaFlow up to 1.2.106 skips a CIRCLE on a depth layer
(defun af:make-round-outline (layer c dia xdata / i r pts)
  (setq i 0 r (/ (af:metres dia) 2.0))
  (repeat 72
    (setq pts (cons (trans (polar c (/ (* pi i) 36.0) r) 1 0) pts) i (1+ i)))
  (af:add-outline layer (reverse pts) T xdata))

;; free shape: click the corners, Enter; closed for the user
(defun af:make-free (layer xdata what / e)
  (af:hint (strcat "After OK: click the corners of the " what " one by one.\n\nPress ENTER when finished. The last side is closed for you."))
  (setq e (af:draw-on layer "_.PLINE"
            (strcat "\nClick the corners of the " what " one by one. Press ENTER when finished.")))
  (cond
    ((not e) nil)
    ((< (cdr (assoc 90 (entget e))) 3)
     (entdel e) (alert "A shape needs at least 3 corners. Nothing was added.") nil)
    (T (af:close e) (af:set-xdata e xdata) e)))

;; shape: 0 circle, 1 rectangle, 2 free
(defun af:make-area (layer shape w l xdata what / c e empty)
  (setq empty (af:model-empty))
  (cond
    ((= shape 2) (setq e (af:make-free layer xdata what)))
    ((setq c (af:ask-centre what))
     (setq e (cond ((/= shape 0) (af:make-rectangle layer c w l xdata))
                   ((wcmatch layer "AF-DEPTH-*") (af:make-round-outline layer c w xdata))
                   (T (af:make-circle layer c w xdata))))))
  (if e (af:remember (list e)))
  (if (and e empty (/= shape 2)) (command "_.ZOOM" "_E" "_.ZOOM" "0.8x"))
  e)

(defun af:pool-xdata (depth) (list "kind=pool" (strcat "depth=" (rtos depth 2 3))))

;;; ----------------------------------------------------------------- items --

;; number of the next automatic tag of a family
(defun af:next-number (code) (atoi (substr (af:next-tag code) (+ 2 (strlen code)))))

(defun af:place-key (pt s) (strcat (rtos (/ (car pt) s) 2 3) "," (rtos (/ (cadr pt) s) 2 3)))

;; WCS positions (3 decimals of a metre) of one item's symbols already in the drawing
(defun af:item-places (it / ss i s out)
  (setq s (af:units-per-metre) i 0)
  (if (setq ss (ssget "_X" (list '(0 . "INSERT") '(2 . "AF_FIXTURE") (cons 8 (car it)))))
    (repeat (sslength ss)
      (setq out (cons (af:place-key (cdr (assoc 10 (entget (ssname ss i)))) s) out) i (1+ i))))
  out)

;; places: ((WCS-point degrees) ...). An item already at the same spot is not doubled.
;; Returns (placed skipped).
(defun af:place-many (it places / n made skipped taken s key)
  (setq n (af:next-number (caddr it)) skipped 0 taken (af:item-places it) s (af:units-per-metre))
  (foreach p places
    (setq key (af:place-key (car p) s))
    (if (member key taken)
      (setq skipped (1+ skipped))
      (progn
        (setq made (cons (af:place-item (cadr it) (car p) (cadr p) (strcat (caddr it) "-" (af:pad3 n))) made)
              taken (cons key taken) n (1+ n))
        (if (and (car made) (caddr p)) (af:xset (car made) (caddr p))))))
  (af:remember made)
  (list (length made) skipped))

(defun af:ring-places (c dia count / i a r out)
  (setq i 0 r (/ (af:metres dia) 2.0))
  (repeat count
    (setq a (/ (* 2.0 pi i) count) i (1+ i))
    (setq out (cons (list (trans (polar c a r) 1 0) (* 180.0 (/ (af:ucs-angle-to-wcs a) pi))) out)))
  (reverse out))

(defun af:line-places (a b count / i f out)
  (setq i 0)
  (repeat count
    (setq f (if (= count 1) 0.0 (/ (float i) (1- count))) i (1+ i))
    (setq out (cons (list (trans (mapcar '(lambda (p q) (+ p (* f (- q p)))) a b) 1 0) 0.0) out)))
  (reverse out))

(defun af:do-items (grp / it v c a b pt n)
  (if (setq it (af:choose grp nil))
    (cond
      ((= *af:how* "ring")
       (if (and (setq v (af:form "Items in a circle"
                          '(("n" "How many?" "int" "12") ("d" "Circle diameter (metres)" "num" "6"))))
                (setq c (getpoint "\nClick the CENTRE of the circle of items: ")))
         (af:place-many it (af:ring-places c (af:val "d" v) (af:val "n" v)))))
      ((= *af:how* "line")
       (if (and (setq v (af:form "Items in a line" '(("n" "How many?" "int" "10"))))
                (setq a (getpoint "\nClick where the line STARTS: "))
                (setq b (getpoint a "\nClick where the line ENDS: ")))
         (af:place-many it (af:line-places a b (af:val "n" v)))))
      (T
       (setq n 0)
       (while (setq pt (getpoint (strcat "\nClick where each " (nth 3 it) " goes. Press ENTER when finished ("
                                         (itoa n) " placed): ")))
         (setq n (+ n (car (af:place-many it (list (list (trans pt 1 0) 0.0)))))))))))

;; (label layer)
(setq *af:areas*
  '(("Basin (the pool)" "AF-BASIN") ("Island inside a basin" "AF-BASIN-ISLAND")
    ("Grass" "AF-LAND-GRASS") ("Paving" "AF-LAND-PAVING") ("Planting soil" "AF-LAND-SOIL")
    ("Rock or gravel" "AF-LAND-ROCK") ("Sand" "AF-LAND-SAND") ("Audience area" "AF-LAND-AUDIENCE")))

;;; -------------------------------------------------------- steps 1 and 3 --

(defun af:do-basin (shape / v)
  (setq v (cond
    ((= shape 0) (af:form "Round basin"
       '(("w" "Diameter (metres)" "num" "12") ("z" "Water depth (metres)" "num" "0.8"))))
    ((= shape 1) (af:form "Rectangle basin"
       '(("w" "Width, left to right (metres)" "num" "20") ("l" "Length, up and down (metres)" "num" "10")
         ("z" "Water depth (metres)" "num" "0.8"))))
    (T (af:form "Free shape basin" '(("z" "Water depth (metres)" "num" "0.8"))))))
  (if v (af:make-area "AF-BASIN" shape (af:val "w" v) (af:val "l" v) (af:pool-xdata (af:val "z" v)) "basin")))

(setq *af:shape-fields*
  '(("s" "Shape" "list" 0 ("Circle" "Rectangle" "Free shape (click the corners)"))
    ("w" "Diameter or width (metres)" "num" "2")
    ("l" "Length (rectangle only, metres)" "num" "2")))

(defun af:do-island (/ v)
  (if (setq v (af:form "Island inside the basin" *af:shape-fields*))
    (af:make-area "AF-BASIN-ISLAND" (af:val "s" v) (af:val "w" v) (af:val "l" v) nil "island")))

(defun af:do-land (/ v lands)
  (setq lands (cddr *af:areas*))
  (if (setq v (af:form "Land around the basin"
                (cons (list "a" "Surface" "list" 0 (mapcar 'car lands)) *af:shape-fields*)))
    (af:make-area (cadr (nth (af:val "a" v) lands)) (af:val "s" v) (af:val "w" v) (af:val "l" v) nil "land area")))

(defun af:do-depth (/ v zone)
  (if (setq v (af:form "Part of the basin with another depth"
                (append '(("k" "Kind" "list" 2 ("Shallow" "Medium" "Deep" "Display"))
                          ("z" "Water depth there (metres)" "num" "1.5"))
                        *af:shape-fields*)))
    (progn
      (setq zone (nth (af:val "k" v) '("shallow" "medium" "deep" "display")))
      (af:make-area (strcat "AF-DEPTH-" (strcase zone)) (af:val "s" v) (af:val "w" v) (af:val "l" v)
                    (list "kind=depth" (strcat "zone=" zone) (strcat "depth=" (rtos (af:val "z" v) 2 3)))
                    "depth area"))))

(defun af:draw-pipe (layer)
  (af:hint "After OK: click along the pipe, from start to end.\n\nPress ENTER when finished.")
  (af:draw-on layer "_.PLINE" "\nClick along the pipe. Press ENTER when finished."))

(defun af:do-pipe (/ v e)
  (if (setq v (af:form "Pipe"
                (list '("t" "Kind" "list" 0 ("Supply (to the nozzles)" "Return / overflow" "Drain" "Chemical" "Compressed air"))
                      (list "d" "Size" "list" 4 (mapcar '(lambda (n) (strcat "DN " (itoa n))) *af:pipe-sizes*)))))
    (if (setq e (af:draw-pipe (strcat "AF-PIPE-" (nth (af:val "t" v) *af:pipe-types*) "-DN"
                                    (itoa (nth (af:val "d" v) *af:pipe-sizes*)))))
      (af:remember (list e)))))

;; A step is a list of: a new object, ("del" object) or ("item" object its-old-item its-old-strings).
(defun af:do-undo (/ n)
  (if *af:made*
    (progn
      (setq n 0)
      (foreach x (car *af:made*)
        (cond
          ((null x))
          ((= (type x) 'ENAME) (if (entget x) (progn (entdel x) (setq n (1+ n)))))
          ((= (car x) "del") (if (not (entget (cadr x))) (progn (entdel (cadr x)) (setq n (1+ n)))))
          ((entget (cadr x))
           (if (and (caddr x) (/= (af:layer (cadr x)) (car (caddr x)))) (af:change-item (cadr x) (caddr x)))
           (af:xset (cadr x) (cadddr x))
           (setq n (1+ n)))))
      (setq *af:made* (cdr *af:made*))
      (princ (strcat "\nAquaFlow: the last step was undone (" (itoa n) " object(s)).")))
    (alert "There is nothing to undo in this window.")))

;;; ------------------------------------------------------------------ send --

;; 8 digits that stay with this drawing: its creation time, to the second
(defun af:drawing-id (/ s)
  (setq s (rtos (rem (* 1e5 (getvar "TDUCREATE")) 1e8) 2 0))
  (while (< (strlen s) 8) (setq s (strcat "0" s)))
  (substr s 1 8))

;; Permanent item ids. The sent file is a new DWG with new handles, so each symbol carries
;; id=cad-<drawing>-<handle in the user's drawing>: sending again updates the same items.
;; Written on every send, so a symbol made with COPY never keeps the id of its original.
;; Ids that AquaFlow itself wrote (an exported design) are kept; only a copy gets a new one.
(defun af:stamp-ids (/ draw x s seen)
  (setq draw (af:drawing-id))
  (foreach e (af:ss-list (ssget "_X" '((410 . "Model") (0 . "INSERT,CIRCLE,POINT") (8 . "AF-*"))))
    (if (eq 'item (car (af:resolve-layer (cdr (assoc 8 (entget e))))))
      (progn
        (setq x (cdr (assoc -3 (entget e '("AQUAFLOW"))))
              s (if x (apply 'strcat (mapcar '(lambda (p) (if (= 1000 (car p)) (cdr p) "")) (cdar x))) ""))
        (cond
          ((vl-string-search "=" s) (af:xput e (list (cons "id" (strcat "cad-" draw "-" (cdr (assoc 5 (entget e))))))))
          ((or (= s "") (member s seen)) (af:xset e (list (strcat "id=cad-" draw "-" (cdr (assoc 5 (entget e)))))))
          (T (setq seen (cons s seen))))))))

;; does the block of an insert hold AquaFlow objects? (an AutoCAD ARRAY of items)
(defun af:holds-items-p (e / d found)
  (setq d (cdr (assoc -2 (tblsearch "BLOCK" (cdr (assoc 2 (entget e)))))))
  (while (and d (not found))
    (setq found (not (af:own-object-p d)) d (entnext d)))
  found)

;; every AquaFlow object of model space, as a list
(defun af:aquaflow-objects (/ out)
  (setq out (af:ss-list (ssget "_X" '((410 . "Model") (8 . "AF-*")))))
  (append out
    (vl-remove-if-not '(lambda (e) (and (af:own-object-p e) (af:holds-items-p e)))
      (af:ss-list (ssget "_X" '((410 . "Model") (0 . "INSERT") (2 . "`**")))))))

;; (basins items others)
(defun af:totals (/ r basins items others)
  (setq basins 0 items 0 others 0)
  (foreach e (af:ss-list (ssget "_X" '((410 . "Model") (8 . "AF-*"))))
    (setq r (af:resolve-layer (cdr (assoc 8 (entget e)))))
    (cond ((null r))
          ((eq (car r) 'item) (if (member (cdr (assoc 0 (entget e))) '("INSERT" "CIRCLE" "POINT")) (setq items (1+ items))))
          ((= (caddr r) "basin") (setq basins (1+ basins)))
          (T (setq others (1+ others)))))
  (list basins items others))

(defun af:count-text (n one many) (strcat (itoa n) " " (if (= n 1) one many)))

;; close AquaFlow outlines that were left open
(defun af:close-areas (/ r)
  (foreach e (af:ss-list (ssget "_X" '((410 . "Model") (0 . "LWPOLYLINE") (8 . "AF-*"))))
    (setq r (af:resolve-layer (cdr (assoc 8 (entget e)))))
    (if (and r (eq (car r) 'site) (member (caddr r) '("basin" "island" "depth" "land"))) (af:close e))))

(defun af:documents ()
  (cond ((vl-registry-read "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Shell Folders" "Personal"))
        ((strcat (getenv "USERPROFILE") "\\Documents"))))

(defun af:send-path (/ dir name path)
  (setq dir (cond (*af:out-dir*) ((strcat (af:documents) "\\AquaFlow Drawings"))))
  (vl-mkdir dir)
  (setq name (vl-filename-base (getvar "DWGNAME")) path (strcat dir "\\" name " - AquaFlow.dwg"))
  (if (and (findfile path) (not (vl-file-delete path)))      ; still open somewhere
    (setq path (strcat dir "\\" name " - AquaFlow " (rtos (* 1e6 (- (getvar "CDATE") (fix (getvar "CDATE")))) 2 0) ".dwg")))
  path)

;; writes only the AquaFlow objects to their own DWG; returns the path or nil
(defun af:write-dwg (path / objs doc sets ss r)
  (setq objs (mapcar 'vlax-ename->vla-object (af:aquaflow-objects))
        doc (vla-get-ActiveDocument (vlax-get-acad-object)) sets (vla-get-SelectionSets doc))
  (vl-catch-all-apply '(lambda () (vla-Delete (vla-Item sets "AF_SEND"))))
  (setq ss (vla-Add sets "AF_SEND"))
  (setq r (vl-catch-all-apply
    '(lambda ()
       (vlax-invoke ss 'AddItems objs)
       (vla-Wblock doc path ss))))
  (vla-Delete ss)
  (if (vl-catch-all-error-p r)
    (progn (princ (strcat "\nAquaFlow: " (vl-catch-all-error-message r))) nil)
    (findfile path)))

(defun af:do-send (/ n path f)
  (setq f (af:follow))
  (af:close-areas)
  (setq n (af:totals))
  (cond
    ((= 0 (car n))
     (alert "There is no basin yet.\n\nDo step 1 first: draw the basin, or click your own lines and say they are the basin."))
    ((progn (af:stamp-ids) (not (setq path (af:write-dwg (af:send-path)))))
     (alert "The file for AquaFlow could not be saved.\n\nClose other copies of it and try again."))
    ((findfile *af:app-exe*)
     (startapp (strcat "\"" *af:app-exe* "\"") (strcat "\"" path "\""))
     (alert (strcat "Sent to AquaFlow: " (af:count-text (car n) "basin" "basins") ", "
                    (af:count-text (cadr n) "item" "items") "." (af:follow-text f) "\n\nAquaFlow is opening. Press the green IMPORT button there."
                    "\n\nIf it does not show your drawing, choose Import CAD in AquaFlow and pick:\n" path))
     T)
    (T (alert (strcat (af:follow-text f) (if (= "" (af:follow-text f)) "" "\n\n") "AquaFlow Studio was not found on this PC.\n\nThe file is saved here. Open it in AquaFlow with Import CAD:\n" path))
       T)))

;;; ------------------------------------------------------------ the window --

(defun af:main-lines ()
  '("af_main : dialog { label = \"AquaFlow - draw your fountain\";"
    "  : text { key = \"status\"; width = 66; }"
    "  : boxed_column { label = \"Already drawn in this drawing?\";"
    "    : button { key = \"assign\"; label = \"CLICK IT AND SAY WHAT IT IS\"; }"
    "  }"
    "  : boxed_column { label = \"1.  Basin (the pool)\";"
    "    : row {"
    "      : button { key = \"rect\";   label = \"Rectangle\"; }"
    "      : button { key = \"circle\"; label = \"Circle\"; }"
    "      : button { key = \"free\";   label = \"Free shape\"; }"
    "      : button { key = \"island\"; label = \"Island\"; }"
    "    }"
    "  }"
    "  : boxed_column { label = \"2.  Fountain items\";"
    "    : radio_row { key = \"how\";"
    "      : radio_button { key = \"one\";  label = \"One by one\"; }"
    "      : radio_button { key = \"ring\"; label = \"In a circle\"; }"
    "      : radio_button { key = \"line\"; label = \"In a line\"; }"
    "    }"
    "    : row {"
    "      : button { key = \"i_NOZ\"; label = \"Nozzle\"; }"
    "      : button { key = \"i_M1\"; label = \"1D nozzle\"; }"
    "      : button { key = \"i_M2\"; label = \"2D nozzle\"; }"
    "      : button { key = \"i_M3\"; label = \"3D nozzle\"; }"
    "    }"
    "    : row {"
    "      : button { key = \"i_LGT\"; label = \"Light\"; }"
    "      : button { key = \"i_LSR\"; label = \"Laser\"; }"
    "      : button { key = \"i_PMP\"; label = \"Pump\"; }"
    "      : button { key = \"i_VLV\"; label = \"Valve\"; }"
    "    }"
    "    : row {"
    "      : button { key = \"i_FIR\"; label = \"Flame\"; }"
    "      : button { key = \"i_PYR\"; label = \"Fireworks\"; }"
    "      : button { key = \"i_FOG\"; label = \"Fog\"; }"
    "      : button { key = \"i_FX\"; label = \"Air shooter\"; }"
    "    }"
    "    : button { key = \"i_ALL\"; label = \"All other items: sensors, controls, filters, electrical ...\"; }"
    "  }"
    "  : boxed_row { label = \"3.  Extra (you can skip this)\";"
    "    : button { key = \"pipe\";  label = \"Pipe\"; }"
    "    : button { key = \"depth\"; label = \"Other depth\"; }"
    "    : button { key = \"land\";  label = \"Land\"; }"
    "  }"
    "  : boxed_column { label = \"4.  Finish\";"
    "    : button { key = \"send\"; label = \"SEND TO AQUAFLOW\"; }"
    "  }"
    "  : popup_list { key = \"unit\"; label = \"This drawing is in\"; width = 40; }"
    "  : text { key = \"size\"; width = 66; }"
    "  errtile;"
    "  : row {"
    "    : button { key = \"undo\"; label = \"Undo last step\"; }"
    "    : button { key = \"cancel\"; label = \"Close\"; is_cancel = true; }"
    "  }"
    "}"))

(defun af:size-text (/ a b s)
  (setq a (getvar "EXTMIN") b (getvar "EXTMAX") s (af:units-per-metre))
  (cond ((not (af:unit-index)) "")
        ((or (af:model-empty) (> (car a) (car b))) "")
        (T (strcat "The whole drawing is " (af:short (/ (- (car b) (car a)) s)) " x "
                   (af:short (/ (- (cadr b) (cadr a)) s)) " metres. Wrong? Change the unit above."))))

;; runs inside af:main
(defun af:press (key)
  (setq *af:how* (get_tile "how"))
  (if (or (af:unit-index) (= key "undo"))
    (progn (setq act key) (setq *af:pos* (done_dialog 1)))
    (progn (set_tile "error" "First choose the unit of this drawing.") (mode_tile "unit" 2))))

(defun af:set-unit (index / names)
  (setq names (if blank (1- index) index))
  (if (>= names 0) (setvar "INSUNITS" (cadr (nth names *af:units*))))
  (set_tile "error" "")
  (set_tile "size" (af:size-text)))

;; shows the window; returns the pressed button or nil
(defun af:main (/ dcl id act n blank)
  (setq dcl (af:dcl-write (af:main-lines)) id (load_dialog dcl) n (af:totals) blank (not (af:unit-index)))
  (if (if *af:pos* (new_dialog "af_main" id "" *af:pos*) (new_dialog "af_main" id))
    (progn
      (set_tile "status"
        (if (= 0 (apply '+ n)) "Click what is already drawn, or start with step 1. This window comes back."
          (strcat "In this drawing: " (af:count-text (car n) "basin" "basins") ", "
                  (af:count-text (cadr n) "item" "items") ", " (af:count-text (caddr n) "extra" "extras") ".")))
      (set_tile "how" *af:how*)
      (af:fill-list "unit" (append (if blank '("- choose -")) (mapcar 'car *af:units*)) (cond ((af:unit-index)) (0)))
      (set_tile "size" (af:size-text))
      (action_tile "unit" "(af:set-unit (atoi $value))")
      (foreach k '("rect" "circle" "free" "island" "assign" "i_NOZ" "i_M1" "i_M2" "i_M3" "i_LGT" "i_LSR"
                   "i_PMP" "i_VLV" "i_FIR" "i_PYR" "i_FOG" "i_FX" "i_ALL" "pipe" "depth" "land" "send" "undo")
        (action_tile k "(af:press $key)"))
      (action_tile "cancel" "(setq *af:how* (get_tile \"how\")) (setq *af:pos* (done_dialog 0))")
      (start_dialog)))
  (unload_dialog id)
  (vl-file-delete dcl)
  act)

(defun af:run (act)
  (cond
    ((= act "rect") (af:do-basin 1))
    ((= act "circle") (af:do-basin 0))
    ((= act "free") (af:do-basin 2))
    ((= act "island") (af:do-island))
    ((= act "assign") (af:do-assign))
    ((= act "i_ALL") (af:do-items "SNS"))
    ((wcmatch act "i_*") (af:do-items (substr act 3)))
    ((= act "pipe") (af:do-pipe))
    ((= act "depth") (af:do-depth))
    ((= act "land") (af:do-land))
    ((= act "undo") (af:do-undo))
    ((= act "send") (af:do-send))))

(defun c:AF (/ act layer r go dyn *error*)
  (defun *error* (msg) (if dyn (setvar "DYNMODE" dyn)) (princ))
  (setq dyn (getvar "DYNMODE"))
  (setvar "DYNMODE" 3)                                              ; prompts beside the cursor
  (if (= 0 (getvar "TILEMODE")) (setvar "TILEMODE" 1))              ; work on the Model tab
  (if (and (af:model-empty) (not (member (getvar "INSUNITS") '(4 5 6))))
    (setvar "INSUNITS" 4))                                          ; new drawing: millimetres
  (setq go T)
  (while (and go (setq act (af:main)))
    (setq layer (getvar "CLAYER") r (vl-catch-all-apply 'af:run (list act)))
    (while (> (getvar "CMDACTIVE") 0) (command))
    (if (/= layer (getvar "CLAYER")) (setvar "CLAYER" layer))
    (cond
      ((not (vl-catch-all-error-p r)) (if (and r (= act "send")) (setq go nil)))
      ;; Esc only stops the step: the window comes back
      ((not (wcmatch (strcase (vl-catch-all-error-message r)) "*CANCEL*,CONSOLE BREAK*"))
       (alert (strcat "That step did not work:\n" (vl-catch-all-error-message r))))))
  (setvar "DYNMODE" dyn)
  (princ "\nType AF to open the AquaFlow window again.")
  (princ))

(princ "\nAquaFlow is ready. Type AF and press ENTER.")
(princ)
