import { prisma } from "../db.js";
import axios from "axios";


// RL Backend URL
const RL_BACKEND_URL = "http://10.72.3.229:8000";

/**
 * Helper function to map survey responses to 13D state vector
 */
const mapSurveyToStateVector = (surveyData) => {
  // Normalize from 1-5 scale to 0-1 scale
  const normalize = (val) => {
    if (val === null || val === undefined) return 0.5; // Default to neutral
    return Math.max(0, Math.min(1, (val - 1) / 4));
  };

  // Map survey questions to state dimensions
  const state13 = [
    // [0] abandonment_rate - focus difficulty
    normalize(surveyData.focus_on_task_ability),
    
    // [1] hesitation_time - planning difficulty
    normalize(surveyData.plan_difficulty),
    
    // [2] dwell_time - hyperfocus tendency
    normalize(surveyData.hyperfocus_on_interest),
    
    // [3] task_switch_rate - distraction level
    normalize(surveyData.easily_distracted),
    
    // [4] error_rate - social cue understanding (inverse)
    1 - normalize(surveyData.understand_social_cues),
    
    // [5] completion_time - forgetfulness
    normalize(surveyData.forgetfulness),
    
    // [6] navigation_depth - routine preference
    normalize(surveyData.prefer_routines),
    
    // [7] backtrack_count - planning difficulty (duplicate for emphasis)
    normalize(surveyData.plan_difficulty),
    
    // [8] help_requests - social difficulty & communication preference
    (normalize(surveyData.social_level) + (1 - normalize(surveyData.prefer_speaking))) / 2,
    
    // [9] session_duration - inverse of sensory overload
    1 - normalize(surveyData.sensory_overload),
    
    // [10] focus_score - inverse of focus difficulty
    1 - normalize(surveyData.focus_on_task_ability),
    
    // [11] frustration_indicator - sensory overload
    normalize(surveyData.sensory_overload),
    
    // [12] engagement_level - inverse of social difficulty
    1 - normalize(surveyData.social_level),
  ];

  return state13;
};

/**
 * Send initial state to RL backend
 */
const sendInitialStateToRL = async (userId, state13, isDivergent, condition) => {
  try {
    console.log(`📤 Sending initial state to RL backend for user ${userId}`);
    console.log(`   State vector: [${state13.map(v => v.toFixed(4)).join(", ")}]`);
    console.log(`   Is Divergent: ${isDivergent}`);
    console.log(`   Condition: ${condition || "N/A"}`);

    const payload = {
      user_id: String(userId),
      state: state13,
      mode: "rl",
      manual_action: null,
      metrics: {
        survey_seed: 1,
        is_initial_state: true,
        is_divergent: isDivergent,
        condition: condition || null,
        timestamp: new Date().toISOString(),
      },
    };

    // Try the dedicated init endpoint first
    let response;
    try {
      response = await axios.post(
        `${RL_BACKEND_URL}/init_user_state`,
        payload,
        {
          timeout: 15000,
          headers: { "Content-Type": "application/json" },
        }
      );
      console.log("✅ Used /init_user_state endpoint");
    } catch (initError) {
      // Fallback to /predict if init endpoint doesn't exist
      console.log("⚠️ /init_user_state not available, using /predict...");
      response = await axios.post(
        `${RL_BACKEND_URL}/predict`,
        payload,
        {
          timeout: 15000,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    console.log("✅ Initial state sent to RL backend successfully");
    console.log(`   Response: ${JSON.stringify(response.data)}`);
    
    return {
      success: true,
      data: response.data,
      user_category: response.data.user_category || "unknown",
      cognitive_load: response.data.cognitive_load || 0,
      ui_recommendations: response.data.ui_recommendations || null,
    };
  } catch (error) {
    console.error("❌ Failed to send initial state to RL backend:", error.message);
    if (error.response) {
      console.error("   Server response:", error.response.data);
    }
    return {
      success: false,
      error: error.message,
    };
  }
};

/**
 * Main form submission handler
 */
export const submitForm = async (req, res) => {
  try {
    const data = req.body;

    console.log("📝 Form submission received:", data);

    // Basic validation
    if (!data.user_id) {
      return res.status(400).json({ error: "Missing user_id" });
    }
    const userIdNum = parseInt(data.user_id, 10);
    if (Number.isNaN(userIdNum)) {
      return res.status(400).json({ error: "user_id must be a number" });
    }

    // Prepare the payload for Prisma
    const formData = {
      userId: userIdNum,
      isDivergent: Boolean(data.isDivergent),
      condition: data.condition || data.type || null,
      focus_on_task_ability: data.focus_on_task_ability ?? null,
      prefer_routines: data.prefer_routines ?? null,
      social_level: data.social_level ?? null,
      easily_distracted: data.easily_distracted ?? null,
      hyperfocus_on_interest: data.hyperfocus_on_interest ?? null,
      plan_difficulty: data.plan_difficulty ?? null,
      sensory_overload: data.sensory_overload ?? null,
      forgetfulness: data.forgetfulness ?? null,
      prefer_speaking: data.prefer_speaking ?? null,
      understand_social_cues: data.understand_social_cues ?? null,
    };

    // Save to database first
    const createdForm = await prisma.form.create({ data: formData });
    console.log("✅ Form saved to database:", createdForm.id);

    // 🎯 NEW: Send initial state to RL backend
    let rlResult = null;
    let state13;

    if (data.isDivergent) {
      // For neurodivergent users, use neutral state (all 0.5)
      console.log("🧠 User is neurodivergent, using neutral state");
      state13 = Array(13).fill(0.5);
    } else {
      // For neurotypical users, map survey responses to state vector
      console.log("📊 User completed survey, mapping to state vector");
      state13 = mapSurveyToStateVector(formData);
    }

    // Send to RL backend (don't block response if it fails)
    rlResult = await sendInitialStateToRL(
      userIdNum,
      state13,
      data.isDivergent,
      formData.condition
    );

    // Return success response with RL data
    return res.status(200).json({
      message: "Form submitted successfully",
      data: createdForm,
      rl_initialization: {
        success: rlResult?.success || false,
        user_category: rlResult?.user_category || null,
        cognitive_load: rlResult?.cognitive_load || null,
        ui_recommendations: rlResult?.ui_recommendations || null,
        state_vector_sent: state13,
      },
    });
  } catch (error) {
    console.error("❌ Form submission error:", error);
    return res.status(500).json({ 
      error: "Failed to submit form",
      details: error.message 
    });
  }
};
