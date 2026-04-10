package services

import (
	"context"
	"fmt"
	"log"
	"strings"
	"time"

	openai "github.com/sashabaranov/go-openai"
)

type ClassificationResult struct {
	Type     string `json:"type"`
	Priority string `json:"priority"`
}

type Classifier struct {
	openaiClient *openai.Client
	useOpenAI    bool
}

func NewClassifier(apiKey string) *Classifier {
	c := &Classifier{}
	if apiKey != "" {
		c.openaiClient = openai.NewClient(apiKey)
		c.useOpenAI = true
		log.Println("✅ OpenAI classifier enabled")
	} else {
		log.Println("⚠️  OpenAI key not set, using keyword-based classifier")
	}
	return c
}

// Classify analyzes the emergency description and returns type + priority
func (c *Classifier) Classify(description string) ClassificationResult {
	if c.useOpenAI {
		result, err := c.classifyWithOpenAI(description)
		if err != nil {
			log.Printf("OpenAI classification failed, falling back to keywords: %v", err)
			return c.classifyWithKeywords(description)
		}
		return result
	}
	return c.classifyWithKeywords(description)
}

// classifyWithOpenAI uses OpenAI GPT to classify the emergency
func (c *Classifier) classifyWithOpenAI(description string) (ClassificationResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	prompt := fmt.Sprintf(`You are an emergency classification AI. Analyze the following emergency report and respond with EXACTLY two lines:
Line 1: The emergency type (must be one of: Fire, Medical, Accident, Other)
Line 2: The priority level (must be one of: High, Medium, Low)

Emergency report: "%s"

Respond with ONLY the type on line 1 and priority on line 2, nothing else.`, description)

	resp, err := c.openaiClient.CreateChatCompletion(ctx, openai.ChatCompletionRequest{
		Model: openai.GPT3Dot5Turbo,
		Messages: []openai.ChatCompletionMessage{
			{
				Role:    openai.ChatMessageRoleSystem,
				Content: "You are an emergency classification system. Respond concisely with exactly the type and priority.",
			},
			{
				Role:    openai.ChatMessageRoleUser,
				Content: prompt,
			},
		},
		MaxTokens:   20,
		Temperature: 0.1,
	})
	if err != nil {
		return ClassificationResult{}, fmt.Errorf("openai request failed: %w", err)
	}

	if len(resp.Choices) == 0 {
		return ClassificationResult{}, fmt.Errorf("no response from OpenAI")
	}

	content := resp.Choices[0].Message.Content
	lines := strings.Split(strings.TrimSpace(content), "\n")

	result := ClassificationResult{
		Type:     "Other",
		Priority: "Medium",
	}

	if len(lines) >= 1 {
		emergencyType := strings.TrimSpace(lines[0])
		switch {
		case strings.Contains(strings.ToLower(emergencyType), "fire"):
			result.Type = "Fire"
		case strings.Contains(strings.ToLower(emergencyType), "medical"):
			result.Type = "Medical"
		case strings.Contains(strings.ToLower(emergencyType), "accident"):
			result.Type = "Accident"
		default:
			result.Type = "Other"
		}
	}

	if len(lines) >= 2 {
		priority := strings.TrimSpace(lines[1])
		switch {
		case strings.Contains(strings.ToLower(priority), "high"):
			result.Priority = "High"
		case strings.Contains(strings.ToLower(priority), "low"):
			result.Priority = "Low"
		default:
			result.Priority = "Medium"
		}
	}

	log.Printf("🤖 OpenAI classified: Type=%s, Priority=%s", result.Type, result.Priority)
	return result, nil
}

// classifyWithKeywords uses keyword matching as fallback
func (c *Classifier) classifyWithKeywords(description string) ClassificationResult {
	desc := strings.ToLower(description)

	result := ClassificationResult{
		Type:     "Other",
		Priority: "Medium",
	}

	// --- Type Classification ---
	fireKeywords := []string{"fire", "burn", "burning", "flame", "smoke", "blaze", "inferno", "arson", "wildfire", "explosion", "gas leak"}
	medicalKeywords := []string{"blood", "bleeding", "heart", "attack", "injury", "injured", "unconscious", "breathing", "wound", "pain", "ambulance", "medical", "stroke", "seizure", "faint", "choking", "allergy", "allergic", "fracture", "broken bone", "poisoning", "overdose"}
	accidentKeywords := []string{"crash", "accident", "collision", "car", "vehicle", "hit", "road", "traffic", "rollover", "pile-up", "derail", "wreck"}

	fireScore := countKeywordMatches(desc, fireKeywords)
	medicalScore := countKeywordMatches(desc, medicalKeywords)
	accidentScore := countKeywordMatches(desc, accidentKeywords)

	maxScore := fireScore
	result.Type = "Fire"

	if medicalScore > maxScore {
		maxScore = medicalScore
		result.Type = "Medical"
	}
	if accidentScore > maxScore {
		maxScore = accidentScore
		result.Type = "Accident"
	}
	if maxScore == 0 {
		result.Type = "Other"
	}

	// --- Priority Classification ---
	highKeywords := []string{"dying", "death", "dead", "bleeding heavily", "unconscious", "trapped", "critical", "severe", "explosion", "not breathing", "cardiac", "collapsed", "mass", "multiple victims", "life threatening", "emergency"}
	lowKeywords := []string{"minor", "small", "slight", "little", "smell", "suspicious", "non-urgent", "check"}

	highScore := countKeywordMatches(desc, highKeywords)
	lowScore := countKeywordMatches(desc, lowKeywords)

	if highScore > 0 {
		result.Priority = "High"
	} else if lowScore > 0 && maxScore <= 1 {
		result.Priority = "Low"
	} else {
		result.Priority = "Medium"
	}

	log.Printf("🔑 Keyword classified: Type=%s, Priority=%s", result.Type, result.Priority)
	return result
}

func countKeywordMatches(text string, keywords []string) int {
	count := 0
	for _, kw := range keywords {
		if strings.Contains(text, kw) {
			count++
		}
	}
	return count
}
