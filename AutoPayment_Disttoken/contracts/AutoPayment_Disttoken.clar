;; Automated Payment Distribution Contract
;; Distributes payments proportionally to all token holders

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-insufficient-balance (err u101))
(define-constant err-no-tokens (err u102))
(define-constant err-already-claimed (err u103))
(define-constant err-no-distribution (err u104))
(define-constant err-distribution-active (err u105))

;; Data Variables
(define-data-var total-supply uint u1000000) ;; Total token supply
(define-data-var distribution-id uint u0)
(define-data-var total-distributed uint u0)

;; Token balances for each holder
(define-map token-balances principal uint)

;; Distribution tracking
(define-map distributions 
  uint 
  {
    total-amount: uint,
    claimed-amount: uint,
    is-active: bool,
    timestamp: uint
  }
)

;; Tracking claims per distribution per user
(define-map user-claims 
  {distribution-id: uint, user: principal}
  bool
)

;; Read-only functions

(define-read-only (get-balance (account principal))
  (default-to u0 (map-get? token-balances account))
)

(define-read-only (get-total-supply)
  (var-get total-supply)
)

(define-read-only (get-distribution-info (dist-id uint))
  (map-get? distributions dist-id)
)

(define-read-only (get-current-distribution-id)
  (var-get distribution-id)
)

(define-read-only (has-claimed (dist-id uint) (user principal))
  (default-to false (map-get? user-claims {distribution-id: dist-id, user: user}))
)

(define-read-only (calculate-share (user principal) (total-amount uint))
  (let
    (
      (user-balance (get-balance user))
      (supply (var-get total-supply))
    )
    (if (is-eq supply u0)
      u0
      (/ (* user-balance total-amount) supply)
    )
  )
)

;; Public functions

;; Initialize token balance for a user (for testing/demo purposes)
(define-public (set-balance (account principal) (amount uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (ok (map-set token-balances account amount))
  )
)

;; Transfer tokens between users
(define-public (transfer (amount uint) (sender principal) (recipient principal))
  (let
    (
      (sender-balance (get-balance sender))
      (recipient-balance (get-balance recipient))
    )
    (asserts! (is-eq tx-sender sender) err-owner-only)
    (asserts! (>= sender-balance amount) err-insufficient-balance)
    (map-set token-balances sender (- sender-balance amount))
    (map-set token-balances recipient (+ recipient-balance amount))
    (ok true)
  )
)

;; Create a new distribution
(define-public (create-distribution (amount uint))
  (let
    (
      (new-dist-id (+ (var-get distribution-id) u1))
      (contract-balance (stx-get-balance (as-contract tx-sender)))
    )
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (>= contract-balance amount) err-insufficient-balance)
    
    ;; Store distribution info
    (map-set distributions new-dist-id {
      total-amount: amount,
      claimed-amount: u0,
      is-active: true,
      timestamp: burn-block-height
    })
    
    ;; Update distribution ID
    (var-set distribution-id new-dist-id)
    (var-set total-distributed (+ (var-get total-distributed) amount))
    
    (ok new-dist-id)
  )
)

;; Claim share from a distribution
(define-public (claim-distribution (dist-id uint))
  (let
    (
      (distribution (unwrap! (map-get? distributions dist-id) err-no-distribution))
      (user-balance (get-balance tx-sender))
      (user-share (calculate-share tx-sender (get total-amount distribution)))
      (already-claimed (has-claimed dist-id tx-sender))
    )
    (asserts! (get is-active distribution) err-no-distribution)
    (asserts! (> user-balance u0) err-no-tokens)
    (asserts! (not already-claimed) err-already-claimed)
    
    ;; Mark as claimed
    (map-set user-claims {distribution-id: dist-id, user: tx-sender} true)
    
    ;; Update claimed amount
    (map-set distributions dist-id 
      (merge distribution {claimed-amount: (+ (get claimed-amount distribution) user-share)})
    )
    
    ;; Transfer STX to user
    (as-contract (stx-transfer? user-share tx-sender tx-sender))
  )
)

;; Close a distribution (prevent further claims)
(define-public (close-distribution (dist-id uint))
  (let
    (
      (distribution (unwrap! (map-get? distributions dist-id) err-no-distribution))
    )
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (asserts! (get is-active distribution) err-no-distribution)
    
    (map-set distributions dist-id (merge distribution {is-active: false}))
    (ok true)
  )
)

;; Deposit STX to contract for distributions
(define-public (deposit-funds (amount uint))
  (stx-transfer? amount tx-sender (as-contract tx-sender))
)

;; Emergency withdraw (owner only)
(define-public (emergency-withdraw (amount uint))
  (begin
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    (as-contract (stx-transfer? amount tx-sender contract-owner))
  )
)

;; Get contract balance
(define-read-only (get-contract-balance)
  (stx-get-balance (as-contract tx-sender))
)