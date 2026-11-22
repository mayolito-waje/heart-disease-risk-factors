"""Human-friendly field definitions for the Heart Risk Explorer.

The UI renders these labels and options directly, so the simulation form uses
plain language rather than CDC variable names.
"""

from __future__ import annotations

AGE_OPTIONS = ["18-24", "25-29", "30-34", "35-39", "40-44", "45-49",
               "50-54", "55-59", "60-64", "65-69", "70-74", "75-79", "80+"]
EDUCATION_OPTIONS = ["Never/K", "Grades 1-8", "Grades 9-11", "HS/GED",
                     "Some college", "College 4+"]
INCOME_OPTIONS = ["<$25k", "$25-50k", "$50-75k", "$75-100k",
                  "$100-150k", "$150k+"]
RACE_OPTIONS = ["White NH", "Black NH", "Other NH", "Multiracial NH", "Hispanic"]
MARITAL_OPTIONS = ["Married", "Previously married", "Never married",
                   "Unmarried couple"]
SMOKING_OPTIONS = ["Never", "Former", "Current"]
DIABETES_OPTIONS = ["No", "Prediabetes", "Yes"]
GENHLTH_OPTIONS = ["Excellent", "Very good", "Good", "Fair", "Poor"]

FIELDS = [
    {
        "key": "age_group", "label": "Age", "group": "About you",
        "type": "select", "options": AGE_OPTIONS, "default": "45-49",
        "help": "Your age bracket.",
    },
    {
        "key": "female", "label": "Sex", "group": "About you",
        "type": "segmented", "options": [{"value": 0, "label": "Male"},
                                          {"value": 1, "label": "Female"}],
        "default": 0, "help": "Sex recorded in the survey.",
    },
    {
        "key": "race", "label": "Race / ethnicity", "group": "About you",
        "type": "select", "options": RACE_OPTIONS, "default": "White NH",
        "help": "Group used by the CDC survey.",
    },
    {
        "key": "education", "label": "Education", "group": "About you",
        "type": "select", "options": EDUCATION_OPTIONS, "default": "College 4+",
        "help": "Highest level completed.",
    },
    {
        "key": "income", "label": "Household income", "group": "About you",
        "type": "select", "options": INCOME_OPTIONS, "default": "$75-100k",
        "help": "Annual income from all sources.",
    },
    {
        "key": "marital", "label": "Marital status", "group": "About you",
        "type": "select", "options": MARITAL_OPTIONS, "default": "Married",
        "help": "Current marital status.",
    },
    {
        "key": "bmi", "label": "Body mass index (BMI)", "group": "Lifestyle",
        "type": "slider", "min": 12, "max": 60, "step": 0.1, "default": 27.0,
        "unit": "kg/m²",
        "help": "Weight in kilograms divided by height in metres squared.",
    },
    {
        "key": "smoking", "label": "Smoking", "group": "Lifestyle",
        "type": "segmented", "options": [{"value": "Never", "label": "Never"},
                                          {"value": "Former", "label": "Former"},
                                          {"value": "Current", "label": "Current"}],
        "default": "Never", "help": "Cigarette smoking status.",
    },
    {
        "key": "inactive", "label": "Physical activity", "group": "Lifestyle",
        "type": "segmented", "options": [{"value": 0, "label": "Active"},
                                          {"value": 1, "label": "Inactive"}],
        "default": 0,
        "help": "Any leisure-time physical activity in the past 30 days.",
    },
    {
        "key": "diabetes", "label": "Diabetes", "group": "Health",
        "type": "segmented", "options": [{"value": "No", "label": "No"},
                                          {"value": "Prediabetes", "label": "Prediabetes"},
                                          {"value": "Yes", "label": "Yes"}],
        "default": "No", "help": "Ever told by a health professional.",
    },
    {
        "key": "hypertension", "label": "High blood pressure", "group": "Health",
        "type": "segmented", "options": [{"value": 0, "label": "No"},
                                          {"value": 1, "label": "Yes"}],
        "default": 0, "help": "Ever told you have high blood pressure.",
    },
    {
        "key": "high_chol", "label": "High cholesterol", "group": "Health",
        "type": "segmented", "options": [{"value": 0, "label": "No"},
                                          {"value": 1, "label": "Yes"}],
        "default": 0, "help": "Ever told your cholesterol is high.",
    },
    {
        "key": "genhlth", "label": "General health", "group": "Health",
        "type": "segmented", "options": [{"value": o, "label": o} for o in GENHLTH_OPTIONS],
        "default": "Good", "help": "How you would rate your overall health.",
    },
    {
        "key": "phys_days", "label": "Poor physical-health days", "group": "Health",
        "type": "slider", "min": 0, "max": 30, "step": 1, "default": 0,
        "unit": "days / month",
        "help": "Days in the past 30 when physical health was not good.",
    },
    {
        "key": "ment_days", "label": "Poor mental-health days", "group": "Health",
        "type": "slider", "min": 0, "max": 30, "step": 1, "default": 0,
        "unit": "days / month",
        "help": "Days in the past 30 when mental health was not good.",
    },
]

FIELDS_BY_KEY = {f["key"]: f for f in FIELDS}

# Low-risk reference used for one-at-a-time counterfactual explanations.
REFERENCE = {
    "age_group": "18-24", "female": 0, "race": "White NH",
    "education": "College 4+", "income": "$150k+", "marital": "Married",
    "bmi": 22.0, "smoking": "Never", "inactive": 0, "diabetes": "No",
    "hypertension": 0, "high_chol": 0, "genhlth": "Excellent",
    "phys_days": 0, "ment_days": 0,
}

DEFAULTS = {f["key"]: f["default"] for f in FIELDS}

GROUPS = ["About you", "Lifestyle", "Health"]
