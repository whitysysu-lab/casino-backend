package main

import (
	"fmt"
	"math"
	"net/http"
	"sort"
	"time"
)

// ==================== 30 SKIN CASES + INVENTORY + UPGRADER (v8.0, RTP 93%, HE +7%) ====================

type skinDef struct {
	ID         string  `json:"id"`
	Name       string  `json:"name"`
	Weapon     string  `json:"weapon"`
	Rarity     string  `json:"rarity"` // common, uncommon, rare, epic, legendary, mythic
	Color      string  `json:"color"`
	PriceCents int64   `json:"-"`
	Price      float64 `json:"price"`
	Weight     int     `json:"-"`
}

type skinCaseDef struct {
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	Tag        string    `json:"tag"`
	Accent     string    `json:"accent"`
	PriceCents int64     `json:"-"`
	Price      float64   `json:"price"`
	Items      []skinDef `json:"items"`
}

var (
	skinCasesCatalog []skinCaseDef
	skinCasesByID    map[string]skinCaseDef
	allSkinsByID     map[string]skinDef
	allSkinsSorted   []skinDef
)

func init() {
	type caseSeed struct {
		id, name, tag, accent string
		price                 float64
		weapons               [7]string
		names                 [7]string
	}
	// 30 unique cases from $0.50 to $500.00, each with its own curated 7-skin pool!
	seeds := []caseSeed{
		{"c01", "Старт Бокс", "Новичок", "#94a3b8", 0.50,
			[7]string{"Glock-18", "P250", "MP9", "FAMAS", "M4A1-S", "AK-47", "Navaja Knife"},
			[7]string{"Песок", "Графит", "Асфальт", "Импульс", "Ночной", "Красный глянец", "Северный лес"}},
		{"c02", "Уличный Сет", "Street", "#38bdf8", 0.80,
			[7]string{"USP-S", "MAC-10", "UMP-45", "Galil AR", "M4A4", "AK-47", "Shadow Daggers"},
			[7]string{"Граффити", "Неон-спрей", "Метро", "Вандал", "Бруклин", "Уличный арт", "Ультрафиолет"}},
		{"c03", "Неон Пистолеты", "Pistols", "#22d3ee", 1.00,
			[7]string{"Glock-18", "P2000", "Five-SeveN", "Tec-9", "USP-S", "Desert Eagle", "Desert Eagle"},
			[7]string{"Лунная ночь", "Кислота", "Гипербист", "Топливо", "Нео-нуар", "Код красный", "Пламя"}},
		{"c04", "Токсик Зона", "Toxic", "#4ade80", 1.50,
			[7]string{"MP7", "P90", "SG 553", "AUG", "M4A1-S", "AK-47", "Gut Knife"},
			[7]string{"Яд", "Радиация", "Биохазард", "Кислотный дождь", "Мутант", "Изумрудный яд", "Гамма-волны"}},
		{"c05", "Киберпанк", "Cyber", "#a855f7", 2.00,
			[7]string{"Glock-18", "MP9", "FAMAS", "M4A4", "AK-47", "AWP", "Falchion Knife"},
			[7]string{"Неон-райдер", "Синтвейв", "Кибер-пульс", "Кибербезопасность", "Неоновая революция", "Нео-нуар", "Допплер"}},
		{"c06", "Арктика", "Ice", "#60a5fa", 2.50,
			[7]string{"P250", "UMP-45", "Galil AR", "M4A1-S", "AK-47", "AWP", "Bowie Knife"},
			[7]string{"Иней", "Метель", "Ледник", "Полярная звезда", "Ледяной уголь", "Снежный вихрь", "Мраморный лёд"}},
		{"c07", "Огненный Шторм", "Fire", "#f97316", 3.00,
			[7]string{"Tec-9", "MAC-10", "M4A4", "AK-47", "Desert Eagle", "AWP", "Flip Knife"},
			[7]string{"Искра", "Угли", "Инферно", "Вулкан-пламя", "Огненный змей", "Дикое пламя", "Кровавая паутина"}},
		{"c08", "АК-47 Коллекция", "Rifles", "#ef4444", 4.00,
			[7]string{"AK-47", "AK-47", "AK-47", "AK-47", "AK-47", "AK-47", "AK-47"},
			[7]string{"Сафари", "Элитное снаряжение", "Красная линия", "Императрица", "Вулкан", "Огненный змей", "Дикий лотос"}},
		{"c09", "M4 Спецназ", "CT Side", "#3b82f6", 5.00,
			[7]string{"M4A4", "M4A1-S", "M4A4", "M4A1-S", "M4A4", "M4A1-S", "M4A4"},
			[7]string{"Магний", "Нитро", "Дезоляция", "Поток информации", "Император", "Добро пожаловать", "Вой"}},
		{"c10", "Ночной Охотник", "Stealth", "#6366f1", 6.00,
			[7]string{"USP-S", "MP9", "SSG 08", "M4A1-S", "AK-47", "AWP", "Huntsman Knife"},
			[7]string{"Тень", "Призрак", "Тёмная вода", "Чёрный лотос", "Ночной кошмар", "Графит", "Ночь"}},
		{"c11", "Самурай", "Japan", "#ec4899", 7.50,
			[7]string{"Glock-18", "MAC-10", "AUG", "M4A4", "AK-47", "AWP", "Stiletto Knife"},
			[7]string{"Сакура", "Кои", "Акихабара", "Темукау", "Кровавый спорт", "Они Тайдзи", "Градиент"}},
		{"c12", "Снайпер AWP", "AWP", "#14b8a6", 10.00,
			[7]string{"AWP", "AWP", "AWP", "AWP", "AWP", "AWP", "AWP"},
			[7]string{"Ахерон", "Атерис", "Красная линия", "Азимов", "Гиперзверь", "Градиент", "Гунгнир"}},
		{"c13", "Золотая Лихорадка", "Gold", "#eab308", 12.00,
			[7]string{"P250", "Desert Eagle", "M4A1-S", "AK-47", "AWP", "Karambit", "Butterfly Knife"},
			[7]string{"Бронза", "Золотой карп", "Золотая спираль", "Золотая арабеска", "Принц", "Зуб тигра", "Легенды"}},
		{"c14", "Демоны Ада", "Hell", "#dc2626", 15.00,
			[7]string{"FAMAS", "Galil AR", "M4A4", "AK-47", "AWP", "M9 Bayonet", "Karambit"},
			[7]string{"Пепел", "Цербер", "Адское пламя", "Демон", "Красная смерть", "Кровавая паутина", "Автотроника"}},
		{"c15", "Космос и Звёзды", "Space", "#8b5cf6", 18.00,
			[7]string{"Glock-18", "USP-S", "M4A1-S", "AK-47", "AWP", "Bayonet", "Talon Knife"},
			[7]string{"Звёздная пыль", "Орбита", "Комета", "Туманность", "Удар молнии", "Гамма-допплер", "Сапфир"}},
		{"c16", "Перчатки Спорт", "Gloves", "#f59e0b", 22.00,
			[7]string{"Hand Wraps", "Moto Gloves", "Driver Gloves", "Specialist Gloves", "Sport Gloves", "Sport Gloves", "Sport Gloves"},
			[7]string{"Скотч", "Черепаха", "Гоночный зелёный", "Кровавое кимоно", "Порок", "Ящик Пандоры", "Живая изгородь"}},
		{"c17", "Ножи Бабочки", "Knives", "#06b6d4", 25.00,
			[7]string{"Butterfly Knife", "Butterfly Knife", "Butterfly Knife", "Butterfly Knife", "Butterfly Knife", "Butterfly Knife", "Butterfly Knife"},
			[7]string{"Сафари", "Городская маска", "Воронение", "Зуб тигра", "Мраморный градиент", "Градиент", "Изумруд"}},
		{"c18", "Керамбит Прайм", "Karambit", "#10b981", 30.00,
			[7]string{"Karambit", "Karambit", "Karambit", "Karambit", "Karambit", "Karambit", "Karambit"},
			[7]string{"Ночь", "Дамасская сталь", "Ультрафиолет", "Автотроника", "Допплер", "Градиент", "Голубой самоцвет"}},
		{"c19", "Кибер-Дракон", "Dragon", "#f43f5e", 35.00,
			[7]string{"Desert Eagle", "M4A4", "AK-47", "AWP", "Sport Gloves", "M9 Bayonet", "AWP"},
			[7]string{"Кумитэ", "Король драконов", "Рентген", "Дракон", "Омега", "Легенды", "История о драконе"}},
		{"c20", "Изумрудный Сейф", "Emerald", "#22c55e", 45.00,
			[7]string{"USP-S", "M4A1-S", "AK-47", "AWP", "Sport Gloves", "Butterfly Knife", "Karambit"},
			[7]string{"Изумруд", "Малахит", "Гидропоника", "Медуза", "Живая изгородь", "Гамма-волны", "Изумруд"}},
		{"c21", "Рубиновый Люкс", "Ruby", "#e11d48", 55.00,
			[7]string{"Desert Eagle", "M4A4", "AK-47", "AWP", "Specialist Gloves", "M9 Bayonet", "Butterfly Knife"},
			[7]string{"Кровавая паутина", "Вой", "Кровавый спорт", "Пустынная гидра", "Кровавое кимоно", "Рубин", "Рубин"}},
		{"c22", "Сапфировый Трон", "Sapphire", "#2563eb", 65.00,
			[7]string{"USP-S", "M4A1-S", "AK-47", "AWP", "Sport Gloves", "Karambit", "M9 Bayonet"},
			[7]string{"Кобальт", "Синий фосфор", "Поверхностная закалка", "Гунгнир", "Амфибия", "Сапфир", "Сапфир"}},
		{"c23", "VIP Арсенал", "VIP", "#d946ef", 80.00,
			[7]string{"Desert Eagle", "M4A1-S", "AK-47", "AWP", "Sport Gloves", "Butterfly Knife", "Karambit"},
			[7]string{"Пламя", "Добро пожаловать", "Дикий лотос", "Принц", "Порок", "Градиент", "Чёрный жемчуг"}},
		{"c24", "Дракон Лор", "Mythic", "#facc15", 100.00,
			[7]string{"M4A1-S", "AK-47", "AWP", "Sport Gloves", "M9 Bayonet", "Butterfly Knife", "AWP"},
			[7]string{"Рыцарь", "Золотая арабеска", "Пустынная гидра", "Ящик Пандоры", "Изумруд", "Рубин", "Dragon Lore FN"}},
		{"c25", "Миллионер", "Rich", "#fb923c", 130.00,
			[7]string{"M4A4", "AK-47", "AWP", "Sport Gloves", "Karambit", "Butterfly Knife", "AK-47"},
			[7]string{"Вой FT", "Огненный змей FN", "Медуза FN", "Живая изгородь FN", "Сапфир", "Изумруд", "Case Hardened #661"}},
		{"c26", "Кибер-Кит", "Whale", "#38bdf8", 175.00,
			[7]string{"AK-47", "AWP", "M4A4", "Sport Gloves", "M9 Bayonet", "Butterfly Knife", "Karambit"},
			[7]string{"Дикий лотос FN", "Гунгнир FN", "Вой FN", "Порок FN", "Сапфир FN", "Рубин FN", "Blue Gem #387"}},
		{"c27", "Чёрный Бриллиант", "Black", "#94a3b8", 220.00,
			[7]string{"Desert Eagle", "AK-47", "AWP", "Sport Gloves", "Talon Knife", "M9 Bayonet", "Butterfly Knife"},
			[7]string{"Изумрудный ётун", "Рентген FN", "Dragon Lore MW", "Ноктс FN", "Чёрный жемчуг", "Чёрный жемчуг", "Чёрный жемчуг FN"}},
		{"c28", "Олимп Боги", "Olympus", "#fbbf24", 300.00,
			[7]string{"M4A1-S", "AK-47", "AWP", "Sport Gloves", "Karambit", "M9 Bayonet", "AWP"},
			[7]string{"Рыцарь FN", "Золотая арабеска FN", "Принц FN", "Ящик Пандоры FN", "Изумруд FN", "Сапфир FN", "Dragon Lore Souvenir"}},
		{"c29", "Трон Императора", "Emperor", "#c084fc", 400.00,
			[7]string{"M4A4", "AK-47", "AWP", "Sport Gloves", "Butterfly Knife", "Karambit", "Karambit"},
			[7]string{"Вой StatTrak", "Дикий лотос FN", "Гунгнир FN", "Порок FN", "Изумруд FN", "Сапфир FN", "Blue Gem StatTrak"}},
		{"c30", "Императорский $500", "Supreme", "#fde047", 500.00,
			[7]string{"AK-47", "AWP", "Sport Gloves", "M9 Bayonet", "Butterfly Knife", "AWP", "Karambit"},
			[7]string{"Золотая арабеска Souvenir", "Dragon Lore FN", "Ящик Пандоры FN", "Изумруд StatTrak", "Рубин StatTrak", "Dragon Lore Souvenir FN", "Blue Gem #387 FN"}},
	}

	// Exact calibrated multipliers & weights -> 93.04% RTP (+6.96% House Edge on every single case!)
	mults := [7]float64{0.25, 0.52, 0.90, 1.45, 2.50, 5.00, 11.00}
	weights := [7]int{360, 270, 175, 100, 55, 30, 10}
	rarities := [7]string{"common", "common", "uncommon", "rare", "epic", "legendary", "mythic"}
	colors := [7]string{"#94a3b8", "#64748b", "#38bdf8", "#818cf8", "#c084fc", "#f43f5e", "#facc15"}

	skinCasesCatalog = make([]skinCaseDef, 0, len(seeds))
	skinCasesByID = make(map[string]skinCaseDef, len(seeds))
	allSkinsByID = make(map[string]skinDef, len(seeds)*7)
	allSkinsSorted = make([]skinDef, 0, len(seeds)*7)

	for _, sd := range seeds {
		pCents := toCents(sd.price)
		items := make([]skinDef, 0, 7)
		for i := 0; i < 7; i++ {
			spCents := int64(math.Floor(float64(pCents) * mults[i]))
			if spCents < 1 {
				spCents = 1
			}
			sk := skinDef{
				ID:         fmt.Sprintf("%s_s%d", sd.id, i+1),
				Name:       sd.names[i],
				Weapon:     sd.weapons[i],
				Rarity:     rarities[i],
				Color:      colors[i],
				PriceCents: spCents,
				Price:      toDollars(spCents),
				Weight:     weights[i],
			}
			items = append(items, sk)
			allSkinsByID[sk.ID] = sk
			allSkinsSorted = append(allSkinsSorted, sk)
		}
		sc := skinCaseDef{
			ID:         sd.id,
			Name:       sd.name,
			Tag:        sd.tag,
			Accent:     sd.accent,
			PriceCents: pCents,
			Price:      toDollars(pCents),
			Items:      items,
		}
		skinCasesCatalog = append(skinCasesCatalog, sc)
		skinCasesByID[sc.ID] = sc
	}
	sort.Slice(allSkinsSorted, func(i, j int) bool {
		return allSkinsSorted[i].PriceCents < allSkinsSorted[j].PriceCents
	})
}

func (s *Server) handleSkinsCatalog(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"cases": skinCasesCatalog,
		"skins": allSkinsSorted,
	})
}

func (s *Server) handleSkinsInventory(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	isSemi := isSemiMode(ctx)
	rows, err := s.pool.Query(
		ctx,
		`SELECT id, case_id, skin_id, skin_name, weapon, rarity, price_cents
		 FROM user_skins
		 WHERE user_id = $1 AND is_semi = $2 AND status = 'owned'
		 ORDER BY id DESC LIMIT 100`,
		u.UserID, isSemi,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer rows.Close()

	inv := make([]map[string]any, 0)
	for rows.Next() {
		var id, pCents int64
		var cid, sid, sname, weap, rar string
		if rows.Scan(&id, &cid, &sid, &sname, &weap, &rar, &pCents) == nil {
			col := "#94a3b8"
			if def, ok := allSkinsByID[sid]; ok {
				col = def.Color
			}
			inv = append(inv, map[string]any{
				"id":      id,
				"case_id": cid,
				"skin_id": sid,
				"name":    sname,
				"weapon":  weap,
				"rarity":  rar,
				"color":   col,
				"price":   toDollars(pCents),
			})
		}
	}
	bal := u.BalanceCents
	if isSemi {
		bal = u.SemiDemoCents
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"is_semi":   isSemi,
		"balance":   toDollars(bal),
		"inventory": inv,
	})
}

type skinOpenReq struct {
	CaseID string `json:"case_id"`
}

func (s *Server) handleSkinsOpen(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req skinOpenReq
	if err := decodeJSON(r, &req); err != nil {
		writeHandledError(w, err)
		return
	}
	sc, ok := skinCasesByID[req.CaseID]
	if !ok {
		writeError(w, http.StatusBadRequest, "Кейс не найден")
		return
	}
	st := s.getSettings()
	if st.MaxBetEnabled && sc.PriceCents > st.MaxBetCents {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("Цена кейса превышает лимит ставки $%.2f", st.MaxBetUSD))
		return
	}

	isSemi := isSemiMode(ctx)
	hardWeights := [7]int{660, 200, 75, 35, 19, 9, 2}
	hardEdge := s.isHardEdge()
	roll := cryptoRandInt(1000)
	acc := 0
	picked := sc.Items[0]
	for idx, it := range sc.Items {
		wVal := it.Weight
		if hardEdge && idx < len(hardWeights) {
			wVal = hardWeights[idx]
		}
		acc += wVal
		if roll < acc {
			picked = it
			break
		}
	}
	cappedPrice := s.capWin(picked.PriceCents)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var newBal int64
	if isSemi {
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET semi_demo_cents = semi_demo_cents - $1 WHERE user_id = $2 AND semi_demo_cents >= $1 RETURNING semi_demo_cents`,
			sc.PriceCents, u.UserID,
		).Scan(&newBal)
	} else {
		err = tx.QueryRow(
			ctx,
			`UPDATE users SET balance_cents = balance_cents - $1, games_played = games_played + 1, total_wagered_cents = total_wagered_cents + $1
			 WHERE user_id = $2 AND balance_cents >= $1 RETURNING balance_cents`,
			sc.PriceCents, u.UserID,
		).Scan(&newBal)
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, "Недостаточно средств для открытия кейса")
		return
	}

	var invID int64
	err = tx.QueryRow(
		ctx,
		`INSERT INTO user_skins (user_id, case_id, skin_id, skin_name, weapon, rarity, price_cents, is_semi, status)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'owned') RETURNING id`,
		u.UserID, sc.ID, picked.ID, picked.Name, picked.Weapon, picked.Rarity, cappedPrice, isSemi,
	).Scan(&invID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	if !isSemi {
		_ = logTransaction(ctx, tx, u.UserID, "skin_case", cappedPrice-sc.PriceCents, newBal, fmt.Sprintf("%s:%s|%s", sc.Name, picked.Weapon, picked.Name))
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"is_semi": isSemi,
		"cost":    sc.Price,
		"balance": toDollars(newBal),
		"item": map[string]any{
			"id":      invID,
			"case_id": sc.ID,
			"skin_id": picked.ID,
			"name":    picked.Name,
			"weapon":  picked.Weapon,
			"rarity":  picked.Rarity,
			"color":   picked.Color,
			"price":   toDollars(cappedPrice),
		},
	})
}

type skinSellReq struct {
	InvID int64 `json:"inv_id"`
}

func (s *Server) handleSkinsSell(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 45, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req skinSellReq
	if err := decodeJSON(r, &req); err != nil || req.InvID <= 0 {
		writeError(w, http.StatusBadRequest, "Некорректный ID скина")
		return
	}
	isSemi := isSemiMode(ctx)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	var priceCents int64
	var sname, weap string
	err = tx.QueryRow(
		ctx,
		`UPDATE user_skins SET status = 'sold'
		 WHERE id = $1 AND user_id = $2 AND is_semi = $3 AND status = 'owned'
		 RETURNING price_cents, skin_name, weapon`,
		req.InvID, u.UserID, isSemi,
	).Scan(&priceCents, &sname, &weap)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Скин уже продан или не найден")
		return
	}

	var newBal int64
	if isSemi {
		err = tx.QueryRow(ctx, `UPDATE users SET semi_demo_cents = semi_demo_cents + $1 WHERE user_id = $2 RETURNING semi_demo_cents`, priceCents, u.UserID).Scan(&newBal)
	} else {
		err = tx.QueryRow(ctx, `UPDATE users SET balance_cents = balance_cents + $1, total_won_cents = total_won_cents + $1 WHERE user_id = $2 RETURNING balance_cents`, priceCents, u.UserID).Scan(&newBal)
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	if !isSemi {
		_ = logTransaction(ctx, tx, u.UserID, "skin_sell", priceCents, newBal, fmt.Sprintf("%s|%s", weap, sname))
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"sold_price": toDollars(priceCents),
		"balance":    toDollars(newBal),
	})
}

type skinUpgradeReq struct {
	InvID        int64  `json:"inv_id"`
	TargetSkinID string `json:"target_skin_id"`
}

func (s *Server) handleSkinsUpgrade(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u, err := s.getCurrentUser(ctx, r)
	if err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.checkMaintenance(ctx, u.UserID); err != nil {
		writeHandledError(w, err)
		return
	}
	if err := s.limiter.Allow("play", u.UserID, 30, 10*time.Second); err != nil {
		writeHandledError(w, err)
		return
	}
	var req skinUpgradeReq
	if err := decodeJSON(r, &req); err != nil || req.InvID <= 0 {
		writeError(w, http.StatusBadRequest, "Выберите свой скин и целевой скин")
		return
	}
	target, ok := allSkinsByID[req.TargetSkinID]
	if !ok {
		writeError(w, http.StatusBadRequest, "Целевой скин не найден")
		return
	}
	isSemi := isSemiMode(ctx)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}
	defer tx.Rollback(ctx)

	var lockBal int64
	if err := tx.QueryRow(ctx, `SELECT balance_cents FROM users WHERE user_id = $1 FOR UPDATE`, u.UserID).Scan(&lockBal); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	var srcPrice int64
	var srcName, srcWeap string
	err = tx.QueryRow(
		ctx,
		`SELECT price_cents, skin_name, weapon FROM user_skins
		 WHERE id = $1 AND user_id = $2 AND is_semi = $3 AND status = 'owned' FOR UPDATE`,
		req.InvID, u.UserID, isSemi,
	).Scan(&srcPrice, &srcName, &srcWeap)
	if err != nil {
		writeError(w, http.StatusBadRequest, "Исходный скин не найден в инвентаре")
		return
	}

	cappedTarget := s.capWin(target.PriceCents)
	ratio := float64(cappedTarget) / float64(srcPrice)
	if ratio < 1.20 || ratio > 20.0 {
		writeError(w, http.StatusBadRequest, "Целевой скин должен быть дороже в 1.2× – 20× раз")
		return
	}

	// Normal: 93.0% RTP (+7.0% HE); HardEdge: 50.0% RTP (+50.0% HE)
	baseRTP := 93.0
	maxCh, minCh := 77.5, 4.5
	if s.isHardEdge() {
		baseRTP = 50.0
		maxCh, minCh = 41.5, 2.5
	}
	chance := round2(baseRTP / ratio)
	if chance > maxCh {
		chance = maxCh
	}
	if chance < minCh {
		chance = minCh
	}
	roll := float64(cryptoRandInt(10000)) / 100.0
	won := roll < chance

	newStatus := "burned"
	if won {
		newStatus = "upgraded"
	}
	_, _ = tx.Exec(ctx, `UPDATE user_skins SET status = $1 WHERE id = $2`, newStatus, req.InvID)

	var newSkin map[string]any
	if won {
		var newID int64
		err = tx.QueryRow(
			ctx,
			`INSERT INTO user_skins (user_id, case_id, skin_id, skin_name, weapon, rarity, price_cents, is_semi, status)
			 VALUES ($1, 'upgrader', $2, $3, $4, $5, $6, $7, 'owned') RETURNING id`,
			u.UserID, target.ID, target.Name, target.Weapon, target.Rarity, cappedTarget, isSemi,
		).Scan(&newID)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "DB error")
			return
		}
		newSkin = map[string]any{
			"id":      newID,
			"case_id": "upgrader",
			"skin_id": target.ID,
			"name":    target.Name,
			"weapon":  target.Weapon,
			"rarity":  target.Rarity,
			"color":   target.Color,
			"price":   toDollars(cappedTarget),
		}
	}

	if !isSemi {
		net := -srcPrice
		if won {
			net = cappedTarget - srcPrice
		}
		_ = logTransaction(ctx, tx, u.UserID, "skin_upgrade", net, lockBal, fmt.Sprintf("%s->%s|%s(%.1f%%)", srcName, target.Weapon, target.Name, chance))
	}
	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "DB error")
		return
	}

	// Wheel stop angle in degrees [0..360): green win sector is [0 .. chance*3.6)
	stopAngle := round2(roll * 3.6)
	writeJSON(w, http.StatusOK, map[string]any{
		"won":        won,
		"chance":     chance,
		"roll":       roll,
		"stop_angle": stopAngle,
		"new_skin":   newSkin,
	})
}
