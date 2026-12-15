# Defence Training DSLM MVP

## Objective
Adapt Project Indus into a bilingual technical-training DSLM prototype using synthetic, non-sensitive English/Hindi instruction data, then expose it through a local Streamlit booth UI.

## Dataset
File: `synthetic_bilingual_defence_training_1500_complete.jsonl`

- Total: 1,500 records
- English: 705
- Hindi: 625
- Bilingual: 170
- Train: 1,200
- Validation: 150
- Holdout test: 150
- Content is AI-generated, generic, non-sensitive and non-operational.

## Domains
- Underwater acoustics fundamentals
- Maritime/navigation fundamentals
- Communication systems fundamentals
- Radar/sensor fundamentals
- Equipment maintenance principles
- Safety/training practices
- Cybersecurity awareness
- Technical terminology/glossary

## Required MVP behavior
1. Load and run Base Project Indus locally.
2. Adapt the base model using LoRA/PEFT against only the `train` split.
3. Use `validation` during development and keep `test` untouched until final comparison.
4. Compare Base Indus versus adapted DSLM using the same holdout prompts.
5. Provide a Streamlit UI with English/Hindi, learner level, Explain, Explain Simpler, Quiz Me and corrective explanation actions.
6. Keep the application locally runnable for booth use.

## Important boundaries
- No real/classified defence data.
- No operational procedures or equipment-specific settings.
- Do not position synthetic content as authoritative defence training material.
- Do not train on the validation or holdout test records.
