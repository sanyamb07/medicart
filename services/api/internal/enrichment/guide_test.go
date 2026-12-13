package enrichment

import (
	"regexp"
	"strings"
	"testing"
)

func level(g *Guide, topic string) string {
	for _, s := range g.Safety {
		if s.Topic == topic {
			return s.Level
		}
	}
	return ""
}

// Every entry must load and compose for its route without dosage amounts.
func TestGuideDataHoldsNoDosage(t *testing.T) {
	if len(guideClasses) < 150 || len(guideIngredients) < 600 || len(guideCombos) < 20 {
		t.Fatalf("guides did not load: %d classes, %d ingredients, %d combinations", len(guideClasses), len(guideIngredients), len(guideCombos))
	}
	amount := regexp.MustCompile(`(?i)\b\d+(\.\d+)?\s?(mg|mcg|ml|iu|units|tablets?|capsules?|puffs?|drops?)\b`)
	for _, data := range []string{classData, ingredientData, useData} {
		if m := amount.FindString(data); m != "" {
			t.Errorf("dosage amount in guide text: %q", m)
		}
	}
}

func TestBuildGuide(t *testing.T) {
	cases := []struct {
		name, generic, form string
		use                 string // part of the directions
		firstUse            string
	}{
		{"ZOPISIGN 10MG", "Zopiclone", "TABLET", "before bed", "Insomnia"},
		{"MINOXYTOP 5MG", "Minoxidil", "TABLET", "Take it", "Severe high blood pressure"},
		{"MINOXYQURE 5% 60ML", "Minoxidil", "TABLET", "dry scalp", "Hair loss"}, // a lotion listed as a tablet
		{"ACIVIR CREAM 5GM", "Aciclovir", "CREAM", "Apply it", "Cold sores, genital herpes and shingles"},
		{"ACYLOVIR EYE OINT 5GM", "Aciclovir", "OINTMENT", "eye", "Cold sores, genital herpes and shingles"},
		{"KAMAGRA ORAL JELLY", "Sildenafil", "OTHER", "oral jelly", "Erectile dysfunction"},
		{"CANDID CL CAP", "Clindamycin + Clotrimazole", "CAPSULE", "not swallowed", "Vaginal infections"},
		{"MESACOL SUPPOSITORY", "Mesalazine", "TABLET", "Do not swallow", "Ulcerative colitis"},
		{"CLOZOTIC EAR DROPS", "Neomycin,Beclomethasone,Clotrimazole", "DROPS", "in the ear", "Ear infections"},
		{"ACIVIR IV 250MG INJ", "Aciclovir", "INJECTION", "given by injection", "Cold sores, genital herpes and shingles"},
		{"FLOMIST NASAL SPRAY", "Fluticasone", "SPRAY", "each nostril", "Nasal allergy"},
	}
	for _, c := range cases {
		g := BuildGuide(c.name, c.generic, c.form, false)
		if g == nil {
			t.Errorf("%s: no guide", c.name)
			continue
		}
		if !strings.Contains(g.HowToUse, c.use) {
			t.Errorf("%s: directions %q do not mention %q", c.name, g.HowToUse, c.use)
		}
		if len(g.Uses) == 0 || g.Uses[0].Title != c.firstUse {
			t.Errorf("%s: uses %+v, want %q first", c.name, g.Uses, c.firstUse)
		}
		if len(g.Safety) != 6 || len(g.Intro) < 3 || len(g.NotCovered) != 0 {
			t.Errorf("%s: incomplete guide %+v", c.name, g)
		}
	}
}

func TestGuideCombinationTakesTheMostCautiousLevel(t *testing.T) {
	if a := level(BuildGuide("CENFORCE 100", "Sildenafil", "TABLET", false), "alcohol"); a != "caution" {
		t.Errorf("sildenafil alone: alcohol %s", a)
	}
	g := BuildGuide("SUPER P FORCE", "Sildenafil + Dapoxetine", "TABLET", false)
	if a := level(g, "alcohol"); a != "unsafe" {
		t.Errorf("with dapoxetine: alcohol %s, want unsafe", a)
	}
	if len(g.HowItWorks) != 2 || len(g.Uses) != 2 {
		t.Errorf("combination lost an ingredient: %+v", g)
	}
	var azoles []GuideInteraction
	for _, x := range g.Interactions {
		if strings.Contains(strings.ToLower(x.With), "ketoconazole") {
			azoles = append(azoles, x)
		}
	}
	if len(azoles) != 1 || azoles[0].Severity != "severe" {
		t.Errorf("ketoconazole must be listed once, as severe: %+v", azoles)
	}
}

func TestGuideIsHonestAboutWhatItDoesNotKnow(t *testing.T) {
	if g := BuildGuide("D 50MG", "", "TABLET", false); g != nil {
		t.Error("no composition must give no guide")
	}
	if g := BuildGuide("X", "Unobtainium", "TABLET", false); g != nil {
		t.Error("an unknown ingredient must give no guide")
	}
	g := BuildGuide("X", "Cetirizine + Unobtainium", "TABLET", false)
	if g == nil || len(g.NotCovered) != 1 {
		t.Fatalf("unknown ingredient not named: %+v", g)
	}
	for _, s := range g.Safety {
		if s.Level == "safe" {
			t.Errorf("%s is called safe with an unknown ingredient", s.Topic)
		}
	}
}

func TestVeterinaryGuideGivesNoAdviceForPeople(t *testing.T) {
	for _, c := range [][3]string{{"WORMENTEL 222MG", "Fenbendazole", "TABLET"}, {"PETMECTIN INJ", "Ivermectin", "INJECTION"}} {
		g := BuildGuide(c[0], c[1], c[2], true)
		if g == nil || len(g.Safety) != 0 || len(g.Interactions) != 0 || !strings.Contains(g.HowToUse, "veterinary") || len(g.Warnings) == 0 {
			t.Errorf("%s: %+v", c[0], g)
		}
	}
}

func TestGuideForADevice(t *testing.T) {
	g := BuildGuide("BD SYRINGE INS U-40", "Syringe", "DEVICE", false)
	if g == nil || len(g.Safety) != 0 || len(g.SideEffects) != 0 || !strings.Contains(g.Intro[0], "not a medicine") {
		t.Errorf("%+v", g)
	}
}
