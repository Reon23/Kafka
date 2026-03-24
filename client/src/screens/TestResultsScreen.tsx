import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';

interface TestResult {
  category: string;
  score: number;
  maxScore: number;
}

interface TestResultsScreenProps {
  results: TestResult[];
  onContinue: () => void;
}

export const TestResultsScreen: React.FC<TestResultsScreenProps> = ({ results, onContinue }) => {
  const getScorePercentage = (score: number, maxScore: number) => {
    return Math.round((score / maxScore) * 100);
  };

  const getScoreColor = (percentage: number) => {
    if (percentage >= 70) return colors.lightLilac;
    if (percentage >= 50) return colors.mutedTeal;
    return colors.calmGreen;
  };

  const getScoreLabel = (percentage: number) => {
    if (percentage >= 70) return 'High';
    if (percentage >= 50) return 'Medium';
    return 'Low';
  };

  const getCategoryDescription = (category: string) => {
    const descriptions: { [key: string]: string } = {
      'Attention': 'Focus, hyperfocus, and attention regulation patterns',
      'Sensory': 'Sensory processing and sensitivity to environmental stimuli',
      'Social': 'Social interaction preferences and communication styles',
      'Executive': 'Planning, organization, and cognitive flexibility',
      'Communication': 'Language processing and communication patterns'
    };
    return descriptions[category] || 'Assessment category';
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Assessment Complete</Text>
          <Text style={styles.subtitle}>
            Here are your neurodivergent assessment results
          </Text>
        </View>

        <View style={styles.resultsContainer}>
          {Array.from(results).map((result, index) => {
            const percentage = getScorePercentage(result.score, result.maxScore);
            const scoreColor = getScoreColor(percentage);
            const scoreLabel = getScoreLabel(percentage);

            return (
              <View key={index} style={styles.resultCard}>
                <View style={styles.resultHeader}>
                  <Text style={styles.categoryTitle}>{result.category}</Text>
                  <View style={[styles.scoreBadge, { backgroundColor: scoreColor }]}>
                    <Text style={styles.scoreBadgeText}>{scoreLabel}</Text>
                  </View>
                </View>

                <Text style={styles.categoryDescription}>
                  {getCategoryDescription(result.category)}
                </Text>

                <View style={styles.scoreContainer}>
                  <View style={styles.scoreBar}>
                    <View 
                      style={[
                        styles.scoreFill, 
                        { 
                          width: `${percentage}%`,
                          backgroundColor: scoreColor
                        }
                      ]} 
                    />
                  </View>
                  <Text style={styles.scoreText}>
                    {result.score}/{result.maxScore} ({percentage}%)
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>About This Assessment</Text>
          <Text style={styles.infoText}>
            This assessment is designed to help identify potential neurodivergent traits. 
            Results are for informational purposes only and should not be considered a 
            medical diagnosis. If you have concerns about neurodivergence, please consult 
            with a qualified healthcare professional.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.continueButton} onPress={onContinue}>
          <Text style={styles.continueButtonText}>Continue to App</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.softBlue,
    marginBottom: 8,
    fontFamily: 'Lexend_700Bold',
  },
  subtitle: {
    fontSize: 16,
    color: '#000',
    textAlign: 'center',
    lineHeight: 22,
    fontFamily: 'Lexend_400Regular',
  },
  resultsContainer: {
    gap: 20,
    marginBottom: 30,
  },
  resultCard: {
    backgroundColor: colors.warmBeige,
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    fontFamily: 'Lexend_700Bold',
  },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  scoreBadgeText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Lexend_700Bold',
  },
  categoryDescription: {
    fontSize: 14,
    color: '#000',
    marginBottom: 15,
    lineHeight: 20,
    fontFamily: 'Lexend_400Regular',
  },
  scoreContainer: {
    gap: 8,
  },
  scoreBar: {
    height: 8,
    backgroundColor: colors.coolGray,
    borderRadius: 4,
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 4,
  },
  scoreText: {
    fontSize: 14,
    color: '#000',
    fontWeight: '600',
    textAlign: 'right',
    fontFamily: 'Lexend_700Bold',
  },
  infoBox: {
    backgroundColor: colors.warmBeige,
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 8,
    fontFamily: 'Lexend_700Bold',
  },
  infoText: {
    fontSize: 14,
    color: '#000',
    lineHeight: 20,
    fontFamily: 'Lexend_400Regular',
  },
  footer: {
    backgroundColor: colors.warmBeige,
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  continueButton: {
    backgroundColor: colors.buttonPrimary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  continueButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'Lexend_700Bold',
  },
});
