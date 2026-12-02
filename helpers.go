package main

import (
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"math/big"
	"net/http"
	"regexp"
)

type apiError struct {
	Status int
	Detail string
}

func (e *apiError) Error() string {
	return e.Detail
}

func newAPIError(status int, detail string) *apiError {
	return &apiError{Status: status, Detail: detail}
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, detail string) {
	writeJSON(w, status, map[string]string{"detail": detail})
}

func writeHandledError(w http.ResponseWriter, err error) {
	var ae *apiError
	if errors.As(err, &ae) {
		writeError(w, ae.Status, ae.Detail)
		return
	}
	writeError(w, http.StatusInternalServerError, "Внутренняя ошибка сервера")
}

func decodeJSON(r *http.Request, dst any) error {
	defer r.Body.Close()
	lim := io.LimitReader(r.Body, 1<<20) // 1 MB
	dec := json.NewDecoder(lim)
	if err := dec.Decode(dst); err != nil {
		return newAPIError(http.StatusBadRequest, "Некорректный JSON-запрос")
	}
	return nil
}

func toCents(dollars float64) int64 {
	return int64(math.Round(dollars * 100.0))
}

func toDollars(cents int64) float64 {
	return math.Round(float64(cents)) / 100.0
}

func round2(v float64) float64 {
	return math.Round(v*100.0) / 100.0
}

func (s *Server) validateBetCents(dollars float64) (int64, error) {
	if math.IsNaN(dollars) || math.IsInf(dollars, 0) || dollars <= 0 {
		return 0, newAPIError(http.StatusBadRequest, "Некорректная ставка")
	}
	st := s.getSettings()
	if st.MaxBetEnabled {
		if dollars > st.MaxBetUSD+0.0049 {
			return 0, newAPIError(http.StatusBadRequest, fmt.Sprintf("Максимальная ставка — $%.2f", st.MaxBetUSD))
		}
	} else if dollars > 10000000.0 {
		return 0, newAPIError(http.StatusBadRequest, "Слишком большая ставка")
	}
	betCents := toCents(dollars)
	minCents := st.MinBetCents
	if minCents < 10 {
		minCents = 10
	}
	if betCents < minCents {
		return 0, newAPIError(http.StatusBadRequest, fmt.Sprintf("Минимальная ставка — $%.2f", toDollars(minCents)))
	}
	if st.MaxBetEnabled && betCents > st.MaxBetCents {
		return 0, newAPIError(http.StatusBadRequest, fmt.Sprintf("Максимальная ставка — $%.2f", st.MaxBetUSD))
	}
	return betCents, nil
}

func (s *Server) capWin(winCents int64) int64 {
	if winCents < 0 {
		return 0
	}
	st := s.getSettings()
	if st.MaxWinEnabled && winCents > st.MaxWinCents {
		return st.MaxWinCents
	}
	return winCents
}

// cryptoRandInt returns a cryptographically secure random int in [0, max).
func cryptoRandInt(max int) int {
	if max <= 1 {
		return 0
	}
	n, err := rand.Int(rand.Reader, big.NewInt(int64(max)))
	if err != nil {
		panic("crypto/rand failure: " + err.Error())
	}
	return int(n.Int64())
}

func cryptoChoiceString(items []string) string {
	return items[cryptoRandInt(len(items))]
}

func cryptoChoiceInt(items []int) int {
	return items[cryptoRandInt(len(items))]
}

func cryptoShuffleStrings(items []string) {
	for i := len(items) - 1; i > 0; i-- {
		j := cryptoRandInt(i + 1)
		items[i], items[j] = items[j], items[i]
	}
}

func cryptoSampleInts(pool []int, k int) []int {
	cp := make([]int, len(pool))
	copy(cp, pool)
	out := make([]int, 0, k)
	for i := 0; i < k && len(cp) > 0; i++ {
		idx := cryptoRandInt(len(cp))
		out = append(out, cp[idx])
		cp = append(cp[:idx], cp[idx+1:]...)
	}
	return out
}

func containsInt(list []int, target int) bool {
	for _, v := range list {
		if v == target {
			return true
		}
	}
	return false
}

var cardRankRe = regexp.MustCompile(`^(10|[2-9JQKA])`)

func parseCardRank(card string) string {
	m := cardRankRe.FindStringSubmatch(card)
	if len(m) > 1 {
		return m[1]
	}
	return "0"
}

// isHardEdge returns true when Owner enabled ~50% House Edge mode (~50% RTP).
func (s *Server) isHardEdge() bool {
	return s.getSettings().HardEdgeMode
}

// hardEdgeFactor scales ~94% RTP down to ~50% RTP when HardEdgeMode is ON.
func (s *Server) hardEdgeFactor() float64 {
	if s.isHardEdge() {
		return 0.532
	}
	return 1.0
}

// hardEdgeFlip returns true with 46.8% probability when HardEdgeMode is ON (94% * 53.2% ≈ 50% RTP).
func (s *Server) hardEdgeFlip() bool {
	return s.isHardEdge() && cryptoRandInt(1000) < 468
}
