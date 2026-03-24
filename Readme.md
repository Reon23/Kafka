# Manipal Hackathon 2025: Fintech Application for Neurodivergent people

**Team Name:** `Kafka`

**Problem Statement:** `ACCESSIBILITY AND INCLUSIVE DESIGN`

---

## Introduction

Fifteen to twenty percent of the global population is neurodivergent, yet most financial tools cater only to neurotypical users. People with ADHD, autism, dyslexia, or anxiety often face cognitive overload when managing finances. Our project, NeuroFin, is an AI-driven fintech platform designed for neurodivergent users — offering adaptive UI, personalized workflows, and reinforcement-learning-driven support.
By analyzing behavioral patterns, NeuroFin dynamically adjusts task flow, UI complexity, and communication tone to suit individual needs, creating a calmer, simpler, and more inclusive financial experience.


## Local Deployment Instructions

For a complete technical review, code verification, and to ensure reproducibility, the following instructions are provided to set up and run the project locally. This allows for a thorough assessment of the project's architecture and build process.

### Environment Setup:
1. **Kafka/server1** :
   
   `DATABASE_URL=<your_neon_db_url>`  
   `SESSION_SECRET=<your_session_secret>`
   
3. **Kafka/server2** :
   
   `MONGO_URI=<your_mongodb_uri>`

### Method:

**System Requirements:**
* `Node.js (v24.8x or later)`
* `npm (v11.x or later)`
* `Python (v3.13 or later)`

**Steps:**

1. **Clone the repository:**
    ```bash
    git clone [https://github.com/Manipal-Hackathon-2025/Kafka](https://github.com/Manipal-Hackathon-2025/Kafka)
    cd Kafka
    ```
2.  **Setup client:**
    ```bash
    cd client
    npm install
    npm start
    ```
2.  **Setup server1:**
    ```bash
    cd server1
    npm install
    npm run start
    ```
4.  **Setup server2:**
    ```bash
    cd server2
    python -m venv venv
    source venv/bin/activate
    pip install uv uvicorn
    uv pip install -r requirements.txt
    uvicorn serve_unified:app --host 0.0.0.0 --port 8000 --reload
    ```

4.  **Access the application:**
    Use expo go to run the application (By scanning QR provided by client)

---

## Features

Here are the key functionalities of our project:

#### Mobile Application

* **Feature 1:** Adjusts to user workflow.
* **Feature 2:** Modifies UI based on use interaction.
* **Feature 3:** Uses Reinforcement Learning Model.

---

## Tech Stack

* **Frontend:** `react-native`
* **Backend:** `expresss flask`
* **Database:** `neon mongodb-atlas`
* **Machine Learning:** `PyTorch stable-baslines3 openai-gymnasium`
