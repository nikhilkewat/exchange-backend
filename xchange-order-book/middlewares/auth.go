package middlewares

import (
	"encoding/json"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/sirupsen/logrus"
)

func AuthMiddleware(validationAPI string) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			logrus.Warn("Missing Authorization header")
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header required"})
			c.Abort()
			return
		}

		if !strings.HasPrefix(authHeader, "Bearer ") {
			logrus.Warn("Invalid Authorization header format")
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid Authorization header format"})
			c.Abort()
			return
		}

		token := strings.TrimPrefix(authHeader, "Bearer ")
		if token == "" {
			logrus.Warn("Empty token")
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid Authorization header format"})
			c.Abort()
			return
		}

		logrus.Debug("Sending Authorization header to validation API: ", authHeader[:15]+"...")
		req, err := http.NewRequest("GET", validationAPI, nil)
		if err != nil {
			logrus.Error("Failed to create validation request: ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate token"})
			c.Abort()
			return
		}
		req.Header.Set("Authorization", authHeader)

		client := &http.Client{}
		resp, err := client.Do(req)
		if err != nil {
			logrus.Error("Failed to call validation API: ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate token"})
			c.Abort()
			return
		}
		defer resp.Body.Close()

		if resp.StatusCode != http.StatusOK {
			logrus.Warnf("Validation API returned non-200 status: %d", resp.StatusCode)
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or unauthorized token"})
			c.Abort()
			return
		}

		var result struct {
			UserID string `json:"id"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			logrus.Error("Failed to decode validation response: ", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to validate token"})
			c.Abort()
			return
		}

		c.Set("user_id", result.UserID)
		logrus.WithFields(logrus.Fields{
			"user_id": result.UserID,
			"path":    c.Request.URL.Path,
		}).Info("User authenticated")
		c.Next()
	}
}
