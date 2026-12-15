;;; aquaflow_assign.lsp -- "click anything and say what it is" for drawings that already exist
;;;
;;; The user clicks lines, shapes or symbols of their own drawing, chooses which others belong
;;; with them (the same looking ones, everything connected, the whole layer) and says what
;;; they are: an area, a pipe, a guide line or any catalogue item. AquaFlow objects are added on
;;; AF- layers; the user's own objects are never changed.
;;;
;;; Needs aquaflow_items.lsp, aquaflow_tools.lsp and aquaflow_easy.lsp.

(vl-load-com)

(setq *af:curves* "LWPOLYLINE,POLYLINE,CIRCLE,ELLIPSE,SPLINE,LINE,ARC")

;; what the user can say besides the catalogue items: (layer what code label group type)
(setq *af:site-groups* '(("S1" "Pool, depth and land") ("S2" "Pipes and lines")))
(setq *af:site-picks* '(
  ("AF-BASIN" "area" "SITE" "Basin (the pool)" "S1" "")
  ("AF-BASIN-ISLAND" "area" "SITE" "Island inside a basin" "S1" "")
  ("AF-DEPTH-SHALLOW" "area" "SITE" "Other depth: shallow" "S1" "")
  ("AF-DEPTH-MEDIUM" "area" "SITE" "Other depth: medium" "S1" "")
  ("AF-DEPTH-DEEP" "area" "SITE" "Other depth: deep" "S1" "")
  ("AF-DEPTH-DISPLAY" "area" "SITE" "Other depth: display" "S1" "")
  ("AF-LAND-GRASS" "area" "SITE" "Land: grass" "S1" "")
  ("AF-LAND-PAVING" "area" "SITE" "Land: paving" "S1" "")
  ("AF-LAND-SOIL" "area" "SITE" "Land: planting soil" "S1" "")
  ("AF-LAND-ROCK" "area" "SITE" "Land: rock or gravel" "S1" "")
  ("AF-LAND-SAND" "area" "SITE" "Land: sand" "S1" "")
  ("AF-LAND-AUDIENCE" "area" "SITE" "Land: audience area" "S1" "")
  ("" "nothing" "SITE" "Nothing (take away what I said before)" "S1" "")
  ("AF-PIPE-SUPPLY" "pipe" "SITE" "Pipe: supply (to the nozzles)" "S2" "")
  ("AF-PIPE-RETURN" "pipe" "SITE" "Pipe: return / overflow" "S2" "")
  ("AF-PIPE-DRAIN" "pipe" "SITE" "Pipe: drain" "S2" "")
  ("AF-PIPE-CHEMICAL" "pipe" "SITE" "Pipe: chemical" "S2" "")
  ("AF-PIPE-AIR" "pipe" "SITE" "Pipe: compressed air" "S2" "")
  ("AF-GUIDE" "line" "SITE" "Guide line (to place items along in AquaFlow)" "S2" "")
  ("AF-MEASURE" "line" "SITE" "Measurement" "S2" "")))

;;; ------------------------------------------------------------- objects --

(defun af:type (e) (cdr (assoc 0 (entget e))))
(defun af:layer (e) (cdr (assoc 8 (entget e))))
(defun af:handle (e) (cdr (assoc 5 (entget e))))
(defun af:own-object-p (e) (not (wcmatch (strcase (af:layer e)) "AF-*")))

;; a line of any kind; meshes are old-style POLYLINEs too, but no lines
(defun af:curve-p (e)
  (and (wcmatch (af:type e) *af:curves*)
       (not (and (= (af:type e) "POLYLINE") (/= 0 (logand 80 (cdr (assoc 70 (entget e)))))))))

(defun af:closed-p (e) (vlax-curve-isClosed e))
(defun af:len (e) (vlax-curve-getDistAtParam e (vlax-curve-getEndParam e)))
(defun af:flat (p) (list (car p) (cadr p)))

(defun af:ss-list (ss / i out)
  (setq i 0)
  (if ss (repeat (sslength ss) (setq out (cons (ssname ss i) out) i (1+ i))))
  (reverse out))

(defun af:unique (lst / out)
  (foreach x lst (if (not (member x out)) (setq out (cons x out))))
  (reverse out))

;; a name used as a filter: its special characters mean themselves
(defun af:literal (s / out c)
  (setq out "")
  (while (/= s "")
    (setq c (substr s 1 1) s (substr s 2))
    (setq out (strcat out (if (vl-string-search c "#@.*?~[],`") "`" "") c)))
  out)

;; every object of the given types in model space; layer may be nil
(defun af:all (types layer)
  (af:ss-list (ssget "_X" (append (list '(410 . "Model") (cons 0 types))
                                  (if layer (list (cons 8 (af:literal layer))))))))

(defun af:block-name (e / r)
  (setq r (vl-catch-all-apply 'vla-get-EffectiveName (list (vlax-ename->vla-object e))))
  (if (vl-catch-all-error-p r) (cdr (assoc 2 (entget e))) r))

;; what an object looks like: same block, or same kind, layer and size
(defun af:symbol-id (e / ed ty)
  (setq ed (entget e) ty (cdr (assoc 0 ed)))
  (cond ((= ty "INSERT") (strcat "B:" (strcase (af:block-name e))))
        ((= ty "CIRCLE") (strcat "C:" (cdr (assoc 8 ed)) ":" (rtos (cdr (assoc 40 ed)) 2 3)))
        ((= ty "POINT") (strcat "P:" (cdr (assoc 8 ed))))
        (T (strcat "L:" (cdr (assoc 8 ed)) ":" ty ":" (rtos (/ (af:len e) (af:units-per-metre)) 2 3)
                   (if (af:closed-p e) "c" "")))))

(defun af:box (e / a b)
  (vla-GetBoundingBox (vlax-ename->vla-object e) 'a 'b)
  (list (af:flat (vlax-safearray->list a)) (af:flat (vlax-safearray->list b))))
(defun af:box-join (a b)
  (list (mapcar 'min (car a) (car b)) (mapcar 'max (cadr a) (cadr b))))
(defun af:box-meet (a b)
  (and (<= (car (car a)) (car (cadr b))) (<= (car (car b)) (car (cadr a)))
       (<= (cadr (car a)) (cadr (cadr b))) (<= (cadr (car b)) (cadr (cadr a)))))

;; Where the item of a symbol goes: (WCS-point degrees-or-nil). A symbol is one block or point,
;; or lines drawn together: the centre of its biggest circle, else the middle of all.
(defun af:place-of (shapes / e ed best b)
  (setq e (car shapes) ed (entget e))
  (foreach x shapes
    (if (and (= (af:type x) "CIRCLE")
             (or (not best) (> (cdr (assoc 40 (entget x))) (cdr (assoc 40 (entget best))))))
      (setq best x)))
  (cond
    ((= (af:type e) "INSERT") (list (trans (cdr (assoc 10 ed)) e 0) (* 180.0 (/ (cdr (assoc 50 ed)) pi))))
    ((= (af:type e) "POINT") (list (cdr (assoc 10 ed)) nil))
    (best (list (trans (cdr (assoc 10 (entget best))) best 0) nil))
    ((and (not (cdr shapes)) (not (af:closed-p e)))
     (list (vlax-curve-getPointAtDist e (/ (af:len e) 2.0)) nil))
    (T (setq b (af:box e))
       (foreach x (cdr shapes) (setq b (af:box-join b (af:box x))))
       (list (append (mapcar '(lambda (p q) (/ (+ p q) 2.0)) (car b) (cadr b)) '(0.0)) nil))))

;; Picked objects -> symbols: each block or point alone, small lines that touch or overlap
;; together. A long line is never part of a symbol.
(defun af:clusters (shapes / out box hit)
  (foreach e shapes
    (setq box (if (af:curve-p e) (af:box e)))
    (if (and box (<= (distance (car box) (cadr box)) (af:metres 2.0)))
      (progn
        (setq hit (vl-remove-if-not '(lambda (c) (and (car c) (af:box-meet (car c) box))) out))
        (foreach c hit (setq out (vl-remove c out) box (af:box-join box (car c))))
        (setq out (cons (cons box (append (apply 'append (mapcar 'cdr hit)) (list e))) out)))
      (setq out (cons (list nil e) out))))
  (mapcar 'cdr (reverse out)))

;;; ------------------------------------------------- the same, connected --

;; all own objects that look like e
(defun af:same-as (e / id)
  (setq id (af:symbol-id e))
  (vl-remove-if-not
    '(lambda (x) (and (af:own-object-p x)
                      (or (not (wcmatch (af:type x) *af:curves*)) (af:curve-p x))
                      (= id (af:symbol-id x))))
    (af:all (af:type e) (if (= (af:type e) "INSERT") nil (af:layer e)))))

;; (object start end); both are the centre for a closed object
(defun af:ends (e / p)
  (if (and (af:curve-p e) (not (af:closed-p e)))
    (list e (af:flat (vlax-curve-getStartPoint e)) (af:flat (vlax-curve-getEndPoint e)))
    (progn (setq p (af:flat (car (af:place-of (list e))))) (list e p p))))

(defun af:near (a b tol) (and (equal (car a) (car b) tol) (equal (cadr a) (cadr b) tol)))

;; symbols like this one, also turned: the parts must sit at the same places around the first part
(defun af:similar (shapes / tol parts lib anchor out used turn found ok s hit)
  (if (not (cdr shapes))
    (mapcar 'list (af:same-as (car shapes)))
    (progn
      (setq tol (af:metres 0.002) parts (mapcar 'af:ends shapes))
      (foreach p parts
        (if (not (assoc (af:symbol-id (car p)) lib))
          (setq lib (cons (cons (af:symbol-id (car p)) (mapcar 'af:ends (af:same-as (car p)))) lib))))
      (setq anchor (cond ((vl-some '(lambda (p) (if (not (af:near (cadr p) (caddr p) tol)) p)) parts))
                         ((car parts))))
      (foreach x (cdr (assoc (af:symbol-id (car anchor)) lib))
        (if (not (member (car x) used))
          (progn
            (setq turn (if (af:near (cadr anchor) (caddr anchor) tol) 0.0
                         (- (angle (cadr x) (caddr x)) (angle (cadr anchor) (caddr anchor))))
                  found (list (car x)) ok T)
            (foreach p parts
              (if (and ok (not (eq p anchor)))
                (progn
                  (setq s (mapcar '(lambda (q) (polar (cadr x) (+ turn (angle (cadr anchor) q)) (distance (cadr anchor) q)))
                                  (cdr p)))
                  (setq hit (vl-some
                    '(lambda (y)
                       (if (and (not (member (car y) found))
                                (or (and (af:near (cadr y) (car s) tol) (af:near (caddr y) (cadr s) tol))
                                    (and (af:near (cadr y) (cadr s) tol) (af:near (caddr y) (car s) tol))))
                         (car y)))
                    (cdr (assoc (af:symbol-id (car p)) lib))))
                  (if hit (setq found (cons hit found)) (setq ok nil)))))
            (if ok (setq out (cons (reverse found) out) used (append found used))))))
      (reverse out))))

;; do two (object start end) share an end?
(defun af:touch (p r tol)
  (or (af:near (cadr p) (cadr r) tol) (af:near (cadr p) (caddr r) tol)
      (af:near (caddr p) (cadr r) tol) (af:near (caddr p) (caddr r) tol)))

;; open lines of the same layers whose ends meet, starting from the given ones
(defun af:connected (shapes / tol rest queue out p hit)
  (setq tol (af:metres 0.01) queue (mapcar 'af:ends shapes) out shapes)
  (foreach l (af:unique (mapcar 'af:layer shapes))
    (foreach e (af:all *af:curves* l)
      (if (and (not (member e shapes)) (af:curve-p e) (not (af:closed-p e)))
        (setq rest (cons (af:ends e) rest)))))
  (while (setq p (car queue))
    (setq queue (cdr queue) hit nil)
    (foreach r rest (if (af:touch p r tol) (setq hit (cons r hit))))
    (foreach r hit (setq rest (vl-remove r rest) queue (cons r queue) out (cons (car r) out))))
  out)

;; open lines -> groups whose ends meet
(defun af:components (shapes / tol out queue group p hit todo)
  (setq tol (af:metres 0.01) todo (mapcar 'af:ends shapes))
  (while todo
    (setq queue (list (car todo)) group (list (car (car todo))) todo (cdr todo))
    (while (setq p (car queue))
      (setq queue (cdr queue) hit nil)
      (foreach r todo (if (af:touch p r tol) (setq hit (cons r hit))))
      (foreach r hit (setq todo (vl-remove r todo) queue (cons r queue) group (cons (car r) group))))
    (setq out (cons group out)))
  (reverse out))

;;; --------------------------------------------------------------- paths --

;; a line as a list of points; arcs in steps of about 2 degrees
(defun af:points (e / a b n i k step out p q m sag)
  (setq a (vlax-curve-getStartParam e) b (vlax-curve-getEndParam e))
  (if (wcmatch (af:type e) "LWPOLYLINE,POLYLINE,LINE")
    (progn
      (setq i a out (list (af:flat (vlax-curve-getStartPoint e))))
      (while (< i (- b 1e-9))
        (setq step (if (= (af:type e) "LINE") (- b a) 1.0)
              p (af:flat (vlax-curve-getPointAtParam e i))
              q (af:flat (vlax-curve-getPointAtParam e (min b (+ i step))))
              m (af:flat (vlax-curve-getPointAtParam e (min b (+ i (/ step 2.0)))))
              sag (distance m (mapcar '(lambda (x y) (/ (+ x y) 2.0)) p q))
              n (if (< sag (af:metres 0.0005)) 1
                  (max 2 (min 180 (fix (/ (* 4.0 (atan (* 2.0 sag) (max 1e-9 (distance p q)))) 0.035)))))
              k 1)
        (repeat n
          (setq out (cons (af:flat (vlax-curve-getPointAtParam e (min b (+ i (* step (/ (float k) n)))))) out)
                k (1+ k)))
        (setq i (+ i step))))
    (progn
      (setq k 0 n (if (= (af:type e) "SPLINE") 120 (max 4 (fix (/ (- b a) 0.035)))))
      (repeat (1+ n)
        (setq out (cons (af:flat (vlax-curve-getPointAtParam e (+ a (* (- b a) (/ (float k) n))))) out) k (1+ k)))))
  ;; without double points
  (setq p nil q nil)
  (foreach x out (if (not (and p (af:near x p 1e-6))) (setq q (cons x q) p x)))
  q)

;; Joins point lists end to end, nearest end first, while the gap is at most tol.
;; Returns (joined-lists largest-gap).
(defun af:join-paths (paths tol / out cur best d rev gap)
  (setq gap 0.0)
  (while paths
    (setq cur (car paths) paths (cdr paths) best T)
    (while (and best paths)
      (setq best nil)
      (foreach p paths
        ;; (from to turn-it-round put-it-in-front)
        (foreach c (list (list (last cur) (car p) nil nil) (list (last cur) (last p) T nil)
                         (list (car cur) (last p) nil T) (list (car cur) (car p) T T))
          (setq d (distance (car c) (cadr c)))
          (if (and (<= d tol) (or (not best) (< d (car best))))
            (setq best (list d p (caddr c) (cadddr c))))))
      (if best
        (progn
          (setq gap (max gap (car best)) rev (if (caddr best) (reverse (cadr best)) (cadr best))
                paths (vl-remove (cadr best) paths))
          (if (cadddr best)
            (setq cur (append rev (if (af:near (last rev) (car cur) 1e-6) (cdr cur) cur)))
            (setq cur (append cur (if (af:near (last cur) (car rev) 1e-6) (cdr rev) rev)))))))
    (setq out (cons cur out)))
  (list (reverse out) gap))

(defun af:path-length (p / n)
  (setq n 0.0)
  (mapcar '(lambda (a b) (setq n (+ n (distance a b)))) p (cdr p))
  n)

(defun af:path-point (p d / a b l)
  (setq a (car p) p (cdr p))
  (while (and (cdr p) (> d (setq l (distance a (car p)))))
    (setq d (- d l) a (car p) p (cdr p)))
  (setq b (car p) l (distance a b))
  (append (if (< l 1e-9) a (mapcar '(lambda (x y) (+ x (* (- y x) (min 1.0 (/ d l))))) a b)) '(0.0)))

;; count places along each connected line; a closed line has no double place at its start
(defun af:along (curves count / out len closed i)
  (foreach c (append (mapcar 'list (vl-remove-if-not 'af:closed-p curves))
                     (af:components (vl-remove-if 'af:closed-p curves)))
    (foreach p (car (af:join-paths (mapcar 'af:points c) (af:metres 0.01)))
      (setq len (af:path-length p) closed (af:near (car p) (last p) (af:metres 0.01)) i 0)
      (repeat count
        (setq out (cons (list (af:path-point p (if (= count 1) (/ len 2.0) (/ (* len i) (if closed count (1- count))))) 0.0)
                        out)
              i (1+ i)))))
  (reverse out))

;;; ------------------------------------------------- links to the source --
;; An AquaFlow object made from the user's objects carries src=<their handles>. An item also
;; carries sym=<what the symbol looks like> and all=1 when the user chose "all that look the
;; same"; a line or area carries fp=<size and place> and gap=<metres> when a gap was closed.

(defun af:xstrings (e / x)
  (setq x (cdr (assoc -3 (entget e '("AQUAFLOW")))))
  (if x (vl-remove nil (mapcar '(lambda (p) (if (= 1000 (car p)) (cdr p))) (cdar x)))))

;; all values of key=... (a long list is kept in several strings)
(defun af:xvalues (e key / n)
  (setq n (strlen key))
  (vl-remove nil (mapcar '(lambda (s) (if (= (strcase (strcat key "=")) (strcase (substr s 1 (1+ n)))) (substr s (+ n 2))))
                         (af:xstrings e))))
(defun af:xget (e key) (car (af:xvalues e key)))

;; set the strings; nil removes the AQUAFLOW data
(defun af:xset (e strings)
  (if strings (af:set-xdata e strings)
    (entmod (append (entget e) (list (list -3 (list "AQUAFLOW")))))))

;; pairs: ((key . value) ...); a nil value removes the key
(defun af:xput (e pairs / keys)
  (setq keys (mapcar '(lambda (p) (strcase (strcat (car p) "="))) pairs))
  (af:xset e (append
    (vl-remove-if '(lambda (s) (vl-some '(lambda (k) (= k (strcase (substr s 1 (strlen k))))) keys)) (af:xstrings e))
    (vl-remove nil (mapcar '(lambda (p) (if (cdr p) (strcat (car p) "=" (cdr p)))) pairs)))))

(defun af:alive (h / e) (if (and h (/= h "") (setq e (handent h)) (entget e)) e))

(defun af:af-items () (af:ss-list (ssget "_X" '((410 . "Model") (0 . "INSERT") (2 . "AF_FIXTURE")))))
(defun af:af-lines () (af:ss-list (ssget "_X" (list '(410 . "Model") (cons 0 *af:curves*) '(8 . "AF-*")))))

;; handles an AquaFlow object was made from
(defun af:src-list (e)
  (vl-remove "" (apply 'append (mapcar '(lambda (s) (af:split s " ")) (af:xvalues e "src")))))
(defun af:src-key (handles) (if handles (af:join (acad_strlsort handles) " ") ""))

;; handles in strings of at most 200 characters
(defun af:src-strings (shapes / out cur h)
  (setq cur "")
  (foreach e shapes
    (setq h (af:handle e))
    (if (> (+ (strlen cur) (strlen h)) 200) (setq out (cons cur out) cur ""))
    (setq cur (if (= cur "") h (strcat cur " " h))))
  (mapcar '(lambda (s) (strcat "src=" s)) (reverse (cons cur out))))

(defun af:link (shapes all)
  (append (af:src-strings shapes)
          (if (cdr shapes) '("all=0")
            (list (strcat "sym=" (af:symbol-id (car shapes))) (if all "all=1" "all=0")))))

;; size and place of the user's lines, to see that they changed
(defun af:fingerprint (shapes / len xy)
  (setq len 0.0 xy 0.0)
  (foreach e shapes
    (setq len (+ len (af:len e)))
    (foreach p (list (vlax-curve-getStartPoint e) (vlax-curve-getEndPoint e)
                     (vlax-curve-getPointAtParam e (/ (+ (vlax-curve-getStartParam e) (vlax-curve-getEndParam e)) 2.0)))
      (setq xy (+ xy (car p) (* 3.0 (cadr p))))))
  (strcat (rtos len 2 3) "/" (rtos xy 2 3)))

(defun af:link-line (e shapes strings)
  (af:xset e (append strings (list (strcat "fp=" (af:fingerprint shapes))) (af:src-strings shapes))))

(defun af:area-layer-p (layer) (wcmatch (strcase layer) "AF-BASIN*,AF-DEPTH*,AF-LAND*"))

;;; ------------------------------------------------------ areas and lines --

;; a closed shape on an AF- layer (a circle stays a circle, except for a depth)
(defun af:copy-closed (e layer / ed new)
  (af:ensure-layer layer (af:layer-color layer))
  (if (and (wcmatch (af:type e) "LWPOLYLINE,CIRCLE,ELLIPSE")
           (not (and (= (af:type e) "CIRCLE") (wcmatch layer "AF-DEPTH-*"))))
    (progn
      (setq ed (vl-remove-if '(lambda (p) (member (car p) '(-1 5 330 360 102 62 420 430 440 6 48 370 39))) (entget e)))
      (setq new (entmakex (subst (cons 8 layer) (assoc 8 ed) ed)))))
  (if new new (af:add-outline layer (cdr (af:points e)) T nil)))

;; Areas from the user's lines: every closed shape, and every ring of connected lines. Lines that
;; do not close are joined to one ring when the largest gap is at most maxgap (nil: leave them).
;; Returns (made lines-left their-largest-gap).
(defun af:area-make (curves layer strings maxgap / tol made left j p gap e)
  (setq tol (af:metres 0.01))
  (foreach c (vl-remove-if-not 'af:closed-p curves)
    (setq e (af:copy-closed c layer))
    (af:link-line e (list c) strings)
    (setq made (cons e made)))
  (foreach c (af:components (vl-remove-if 'af:closed-p curves))
    (setq j (af:join-paths (mapcar 'af:points c) tol) p (car (car j)))
    ;; a polyline that only misses its last side is closed
    (if (and (not (cdr (car j))) (> (length p) 2)
             (or (af:near (car p) (last p) tol)
                 (and (not (cdr c)) (wcmatch (af:type (car c)) "LWPOLYLINE,POLYLINE")
                      (or (not (cdr curves)) (< (distance (car p) (last p)) (* 0.05 (af:path-length p)))))))
      (progn
        (setq e (af:add-outline layer (if (af:near (car p) (last p) tol) (cdr p) p) T nil))
        (af:link-line e c strings)
        (setq made (cons e made)))
      (setq left (append left c))))
  (if left
    (progn
      (setq j (af:join-paths (mapcar 'af:points left) 1e99) p (car (car j))
            gap (max (cadr j) (distance (car p) (last p))))
      (cond
        ((< (length p) 3) (setq gap nil))
        ((and maxgap (<= gap maxgap))
         (setq e (af:add-outline layer (if (af:near (car p) (last p) tol) (cdr p) p) T nil))
         (af:link-line e left (append strings (list (strcat "gap=" (rtos (/ gap (af:units-per-metre)) 2 3)))))
         (setq made (cons e made) left nil)))))
  (list made left gap))

;; pipes, guide lines and measurements from the user's lines; connected lines become one
(defun af:line-make (curves layer strings / made e)
  (if (= layer "AF-MEASURE")
    (foreach c curves
      (setq e (af:add-outline layer (list (vlax-curve-getStartPoint c) (vlax-curve-getEndPoint c)) nil nil))
      (af:link-line e (list c) strings)
      (setq made (cons e made)))
    (foreach c (append (mapcar 'list (vl-remove-if-not 'af:closed-p curves))
                       (af:components (vl-remove-if 'af:closed-p curves)))
      (foreach p (car (af:join-paths (mapcar 'af:points c) (af:metres 0.01)))
        (setq e (af:add-outline layer p nil nil))
        (af:link-line e c strings)
        (setq made (cons e made)))))
  made)

;;; ------------------------------------------------------- saying what it is --

;; another catalogue item for an item that is already there; its permanent id stays
(defun af:change-item (e it / ed a old)
  (setq ed (entget e) old (caddr (af:item-by-layer (cdr (assoc 8 ed)))))
  (af:ensure-layer (car it) (af:item-color (caddr it)))
  (entmod (subst (cons 8 (car it)) (assoc 8 ed) ed))
  (setq a (entnext e))
  (while (and a (= (af:type a) "ATTRIB"))
    (setq ed (entget a) ed (subst (cons 8 (car it)) (assoc 8 ed) ed))
    (cond ((= (cdr (assoc 2 ed)) "AF_ITEM") (setq ed (subst (cons 1 (cadr it)) (assoc 1 ed) ed)))
          ((and (= (cdr (assoc 2 ed)) "TAG") (/= old (caddr it)))
           (setq ed (subst (cons 1 (af:next-tag (caddr it))) (assoc 1 ed) ed))))
    (entmod ed)
    (setq a (entnext a)))
  (entupd e))

;; the kinds of undo entry are read by af:do-undo
(defun af:note-item (e) (list "item" e (af:item-by-layer (af:layer e)) (af:xstrings e)))
(defun af:remove (e) (entdel e) (list "del" e))

;; Returns (added changed already-that). symbols: lists of the user's objects
(defun af:assign-items (it symbols all / have ex places changed same r steps link)
  (setq changed 0 same 0)
  (foreach e (af:af-items)
    (if (af:src-list e) (setq have (cons (cons (af:src-key (af:src-list e)) e) have))))
  (foreach s symbols
    (setq link (af:link s all))
    (if (setq ex (cdr (assoc (af:src-key (mapcar 'af:handle s)) have)))
      (progn
        (setq steps (cons (af:note-item ex) steps))
        (if (= (af:layer ex) (car it)) (setq same (1+ same))
          (progn (af:change-item ex it) (setq changed (1+ changed))))
        (af:xset ex (append (vl-remove-if '(lambda (x) (wcmatch (strcase x) "SRC=*,SYM=*,ALL=*")) (af:xstrings ex)) link)))
      (progn
        (setq r (af:place-of s))
        (setq places (cons (list (car r) (cond ((cadr r)) (0.0)) link) places)))))
  (setq r (if places (af:place-many it (reverse places)) '(0 0)))
  (if steps (af:remember steps))
  (list (car r) changed (+ same (cadr r))))

;; The older AquaFlow lines or areas that the new ones stand for are taken away. Of an older pipe
;; or guide line only partly made from these lines, the rest is drawn again. Returns undo entries.
(defun af:replace-old (new area / handles steps rest groups g made)
  (foreach e new (setq handles (append (af:src-list e) handles)))
  (foreach o (af:af-lines)
    (if (and (not (member o new)) (eq area (if (af:area-layer-p (af:layer o)) T))
             (vl-some '(lambda (h) (member h handles)) (af:src-list o)))
      (progn
        (setq rest (vl-remove nil (mapcar 'af:alive (vl-remove-if '(lambda (h) (member h handles)) (af:src-list o)))))
        (if (or (not area) (not rest))
          (progn
            (if rest
              (progn
                (setq g (list (af:layer o) (af:src-key (af:src-list o))))
                (if (not (assoc g groups))
                  (setq groups (cons (list g rest (vl-remove-if '(lambda (x) (wcmatch (strcase x) "SRC=*,FP=*,GAP=*")) (af:xstrings o))) groups)))))
            (setq steps (cons (af:remove o) steps)))))))
  (foreach x groups
    (setq made (append (af:line-make (cadr x) (car (car x)) (caddr x)) made)))
  (append made steps))

;; takes the AquaFlow meaning away from the user's objects
(defun af:unassign (shapes / handles out sym)
  (setq handles (mapcar 'af:handle shapes))
  (foreach e (append (af:af-items) (af:af-lines))
    (if (vl-some '(lambda (h) (member h handles)) (af:src-list e))
      (progn
        (if (= (af:xget e "all") "1") (setq sym (cons (af:xget e "sym") sym)))
        (setq out (cons (af:remove e) out)))))
  ;; the others of the same look stay, but new ones are not added by themselves any more
  (if sym
    (foreach e (af:af-items)
      (if (member (af:xget e "sym") sym)
        (progn (setq out (cons (af:note-item e) out)) (af:xput e '(("all" . "0")))))))
  out)

;; which objects: returns (all-that-look-the-same? symbols) or nil when cancelled
(defun af:which (clicked / flat opens same conn layers onlayer opts v pick kinds)
  (setq flat (apply 'append clicked)
        opens (vl-remove-if '(lambda (e) (or (not (af:curve-p e)) (af:closed-p e))) flat))
  (foreach c clicked
    (if (not (vl-some '(lambda (x) (member (car c) x)) same))
      (progn
        (foreach s (af:similar c)
          (if (not (vl-some '(lambda (x) (member (car s) x)) same)) (setq same (cons s same))))
        (if (not (vl-some '(lambda (x) (member (car c) x)) same)) (setq same (cons c same))))))
  (if opens (setq conn (append (vl-remove-if '(lambda (e) (member e opens)) flat) (af:connected opens))))
  (setq layers (af:unique (mapcar 'af:layer flat))
        kinds (cond ((vl-every 'af:curve-p flat) *af:curves*)
                    ((vl-some 'af:curve-p flat) (strcat "INSERT,POINT," *af:curves*))
                    ("INSERT,POINT")))
  (foreach l layers
    (setq onlayer (append onlayer
      (vl-remove-if '(lambda (e) (and (wcmatch (af:type e) *af:curves*) (not (af:curve-p e)))) (af:all kinds l)))))
  (if (> (length same) (length clicked))
    (setq opts (list (list (strcat "All that look the same (" (itoa (length same)) ")") T (reverse same)))))
  ;; first choice: for a long line what is connected to it, for a symbol the same symbols
  (if (> (length conn) (length flat))
    (progn
      (setq pick (list (list (strcat "Everything connected to it (" (itoa (length conn)) " lines)") nil (af:clusters conn))))
      (setq opts (if (vl-some '(lambda (e) (> (af:len e) (af:metres 2.0))) opens) (append pick opts) (append opts pick)))))
  (setq opts (append opts (list (list (strcat "Only what I clicked (" (itoa (length flat)) ")") nil clicked))))
  (if (and (> (length onlayer) (length flat)) (/= (length onlayer) (length conn)))
    (setq opts (append opts
      (list (list (strcat "Everything on layer " (af:join layers ", ") " (" (itoa (length onlayer)) ")") nil (af:clusters onlayer))))))
  ;; always start at the first choice, not at the one used last time
  (setq *af:memory* (vl-remove (assoc "Which ones?" *af:memory*) *af:memory*))
  (setq v (if (cdr opts) (af:form "Which ones?" (list (list "w" "Use" "list" 0 (mapcar 'car opts)))) '(("w" . 0))))
  (if v (progn (setq pick (nth (af:val "w" v) opts)) (list (cadr pick) (caddr pick)))))

(defun af:plural (n what) (strcat (itoa n) " x " what))

;; ---- a catalogue item. Returns the message, nil when cancelled.
(defun af:assign-item (what w direct curves / r v box steps)
  (foreach e direct
    (if (= (af:type e) "INSERT")
      (progn (setq steps (cons (af:note-item e) steps)) (af:change-item e what))))
  (if steps (af:remember steps))
  (setq r (list 0 (length steps) 0))
  (if (cadr w)
    (progn
      (setq v '(("p" . 0)) box 0.0)
      (foreach e curves (setq box (max box (apply 'distance (af:box e)))))
      (if (> box (af:metres 2.0))
        (setq v (af:form "Long lines: where do the items go?"
                  '(("p" "Put" "list" 1 ("One in the middle of each" "Several along the line, same distance"))
                    ("n" "How many along the line?" "int" "10")))))
      (cond ((not v) (setq r nil))
            ((= 1 (af:val "p" v))
             (setq v (af:place-many what (af:along curves (max 1 (af:val "n" v))))
                   r (list (car v) (cadr r) (cadr v))))
            (T (setq r (mapcar '+ r (af:assign-items what (cadr w) (car w))))))))
  (if r
    (strcat (if (> (car r) 0) (strcat (af:plural (car r) (nth 3 what)) " added.\n") "")
            (if (> (cadr r) 0) (strcat (itoa (cadr r)) " changed to " (nth 3 what) ".\n") "")
            (if (> (caddr r) 0) (strcat (itoa (caddr r)) " already there.\n") ""))))

;; ---- an area
(defun af:assign-area (what curves / v strings r new left)
  (setq v (cond
    ((= (car what) "AF-BASIN") (af:form "Basin depth" '(("z" "Water depth (metres)" "num" "0.8"))))
    ((wcmatch (car what) "AF-DEPTH-*") (af:form "Depth of this area" '(("z" "Water depth there (metres)" "num" "1.5"))))
    (T T)))
  (if v
    (progn
      (setq strings (cond
        ((= (car what) "AF-BASIN") (af:pool-xdata (af:val "z" v)))
        ((wcmatch (car what) "AF-DEPTH-*")
         (list "kind=depth" (strcat "zone=" (strcase (substr (car what) 10) T)) (strcat "depth=" (rtos (af:val "z" v) 2 3))))))
      (setq r (af:area-make curves (car what) strings nil) new (car r) left (cadr r))
      (if (and left (caddr r)
               (setq v (af:form "The lines do not close"
                         (list (list "g" (strcat "Largest gap: " (rtos (/ (caddr r) (af:units-per-metre)) 2 2) " m") "list" 0
                                     '("Close it for me" "Leave these lines out")))))
               (= 0 (af:val "g" v)))
        (setq r (af:area-make left (car what) strings (caddr r)) new (append (car r) new) left (cadr r)))
      (if new (af:remember (append new (af:replace-old new T))))
      (strcat (if new (strcat (af:plural (length new) (nth 3 what)) " added.\n") "")
              (if left (strcat (itoa (length left)) " line(s) were left out: they do not go around an area.\n") "")))))

;; ---- a pipe, guide line or measurement
(defun af:assign-line (what curves / v new)
  (setq v (if (= (cadr what) "pipe")
    (af:form "Pipe size" (list (list "d" "Size" "list" 4 (mapcar '(lambda (n) (strcat "DN " (itoa n))) *af:pipe-sizes*))))
    T))
  (if v
    (progn
      (setq new (af:line-make curves
                  (if (= (cadr what) "pipe") (strcat (car what) "-DN" (itoa (nth (af:val "d" v) *af:pipe-sizes*))) (car what))
                  nil))
      (af:remember (append new (af:replace-old new nil)))
      (strcat (af:plural (length new) (nth 3 what)) " added.\n"))))

(defun af:do-assign (/ picked own direct w flat what mark msg curves r steps)
  (af:follow)
  (af:hint (strcat "After OK: click lines, shapes or symbols of your drawing, then press ENTER.\n\n"
                   "One is enough: AquaFlow finds the others that look the same or are connected to it.\n"
                   "Then say what they are."))
  (setq picked (af:ss-list (ssget (list (cons 0 (strcat "INSERT,POINT," *af:curves*))))))
  ;; an AquaFlow object on top stands for the user's objects it was made from
  (foreach e picked
    (cond ((and (wcmatch (af:type e) *af:curves*) (not (af:curve-p e))))
          ((af:own-object-p e) (setq own (cons e own)))
          ((setq r (vl-remove nil (mapcar 'af:alive (af:src-list e)))) (setq own (append r own)))
          (T (setq direct (cons e direct)))))
  (setq own (af:unique (reverse own)))
  (cond
    ((not (or own direct))
     (alert (strcat "Nothing was selected.\n\nClick ON a line of your drawing, not on the empty space beside it,"
                    " then press ENTER.")))
    ((not (setq w (if own (af:which (af:clusters own)) '(nil nil)))) nil)
    (T
     (setq flat (apply 'append (cadr w)) curves (vl-remove-if-not 'af:curve-p flat))
     (foreach e (append direct flat) (redraw e 3))
     (setq what (vl-catch-all-apply 'af:choose (list (if (and curves (= (length curves) (length flat))) "S1" "NOZ") T)))
     (foreach e (append direct flat) (redraw e 4))
     (if (and what (not (vl-catch-all-error-p what)))
       (progn
         (setq mark *af:made*)
         (cond
           ((/= (caddr what) "SITE") (setq msg (af:assign-item what w direct curves)))
           ((= (cadr what) "nothing")
            (setq steps (append (af:unassign flat) (mapcar 'af:remove direct)))
            (if steps (af:remember steps))
            (setq msg (if steps "The AquaFlow meaning was taken away.\n" "These had no AquaFlow meaning.\n")))
           ((not curves)
            (alert (strcat "\"" (nth 3 what) "\" needs lines, but you clicked a block, a point or an AquaFlow object.\n\n"
                           "If your lines are inside a block, type EXPLODE, click the block, press ENTER, and try again.")))
           ((= (cadr what) "area") (setq msg (af:assign-area what curves)))
           (T (setq msg (af:assign-line what curves))))
         ;; one undo step for all of it
         (setq steps nil)
         (while (and *af:made* (not (eq *af:made* mark)))
           (setq steps (append (car *af:made*) steps) *af:made* (cdr *af:made*)))
         (if steps (af:remember steps))
         (if (and msg (/= msg "")) (alert (strcat msg "\nYour own lines and symbols were not changed."))))))))

;;; -------------------------------------------- following the user's drawing --
;; Run on Send: moves, removes, adds and makes again the AquaFlow objects, so the user edits only
;; their own drawing.
;; Returns (moved removed added outlines-updated outlines-removed outlines-not-updated).
(defun af:follow (/ moved removed added redone gone stuck seen handles want srcs key s pl old d it g groups layer r keep maxgap)
  (setq moved 0 removed 0 added 0 redone 0 gone 0 stuck 0)
  ;; items
  (foreach e (af:af-items)
    (if (setq srcs (af:src-list e))
      (progn
        (setq key (af:src-key srcs) s (vl-remove nil (mapcar 'af:alive srcs)))
        (cond
          ((member key seen) (af:xput e '(("src") ("sym") ("all"))))   ; a copy of an item stands on its own
          ((not s) (entdel e) (setq removed (1+ removed)))
          (T
           (setq seen (cons key seen) handles (append srcs handles) pl (af:place-of s) old (af:place-of (list e))
                 d (if (cadr pl) (- (cadr pl) (cadr old)) 0.0))
           (if (or (not (af:near (car pl) (car old) (af:metres 0.001))) (> (abs d) 0.01)) (setq moved (1+ moved)))
           (if (not (af:near (car pl) (car old) (af:metres 0.001)))
             (vla-Move (vlax-ename->vla-object e) (vlax-3d-point (car old)) (vlax-3d-point (car pl))))
           (if (> (abs d) 0.01)
             (vla-Rotate (vlax-ename->vla-object e) (vlax-3d-point (car pl)) (* pi (/ d 180.0))))
           (if (and (= (af:xget e "all") "1") (af:item-by-layer (af:layer e)) (not (assoc (af:xget e "sym") want)))
             (setq want (cons (cons (af:xget e "sym") (af:layer e)) want))))))))
  ;; new copies of symbols the user chose "all that look the same" for
  (if want
    (foreach s (af:all (if (vl-some '(lambda (w) (wcmatch (car w) "L:*")) want)
                         (strcat "INSERT,POINT," *af:curves*) "INSERT,CIRCLE,POINT") nil)
      (if (and (af:own-object-p s) (not (member (af:handle s) handles))
               (or (wcmatch (af:type s) "INSERT,POINT") (af:curve-p s))
               (setq it (cdr (assoc (af:symbol-id s) want))))
        (setq pl (af:place-of (list s))
              added (+ added (car (af:place-many (af:item-by-layer it)
                                    (list (list (car pl) (cond ((cadr pl)) (0.0)) (af:link (list s) T))))))
              handles (cons (af:handle s) handles)))))
  ;; areas and lines: one group for each source and layer
  (foreach e (af:af-lines)
    (if (af:src-list e)
      (progn
        (setq g (list (af:layer e) (af:src-key (af:src-list e))))
        (if (setq r (assoc g groups))
          (setq groups (subst (append r (list e)) r groups))
          (setq groups (cons (list g e) groups))))))
  (foreach grp groups
    (setq srcs (vl-remove nil (mapcar 'af:alive (af:src-list (cadr grp)))) layer (car (car grp)))
    (cond
      ((not srcs) (foreach e (cdr grp) (entdel e)) (setq gone (1+ gone)))
      ((and (= (length srcs) (length (af:src-list (cadr grp)))) (= (af:fingerprint srcs) (af:xget (cadr grp) "fp"))))
      (T
       (setq keep (vl-remove-if '(lambda (x) (wcmatch (strcase x) "SRC=*,FP=*,GAP=*")) (af:xstrings (cadr grp)))
             maxgap (if (af:xget (cadr grp) "gap") (* 2.0 (af:metres (atof (af:xget (cadr grp) "gap"))))))
       (setq r (if (af:area-layer-p layer) (af:area-make srcs layer keep maxgap) (list (af:line-make srcs layer keep) nil)))
       (if (and (car r) (not (cadr r)))
         (progn (foreach e (cdr grp) (entdel e)) (setq redone (1+ redone)))
         (progn (foreach e (car r) (entdel e)) (setq stuck (1+ stuck)))))))
  (list moved removed added redone gone stuck))

(defun af:follow-text (f / parts)
  (foreach p (reverse (list (list (nth 0 f) " moved") (list (nth 1 f) " removed") (list (nth 2 f) " added")
                            (list (nth 3 f) " line(s) or area(s) updated") (list (nth 4 f) " line(s) or area(s) removed")))
    (if (> (car p) 0) (setq parts (cons (strcat (itoa (car p)) (cadr p)) parts))))
  (strcat (if parts (strcat "\n\nYour changes in the drawing were followed: " (af:join parts ", ") ".") "")
          (if (> (nth 5 f) 0)
            (strcat "\n\n" (itoa (nth 5 f)) " area(s) could not be updated because of a gap. Close the gap and send again.")
            "")))

(princ)
