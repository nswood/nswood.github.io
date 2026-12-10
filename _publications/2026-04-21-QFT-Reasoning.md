---
title: "Fine-Tuning Small Reasoning Models for Quantum Field Theory"
collection: publications
category: manuscripts
permalink: /publication/2026-04-21-QFT-Reasoning
excerpt: 'Despite the growing application of Large Language Models (LLMs) to theoretical physics, there is little academic exploration into how domain-specific physics reasoning ability develops while training these models. To investigate this, we perform the first academic fine-tuning study of small (7B-parameter) reasoning models dedicated specifically to theoretical physics. Because open-source verifiable training data required to train such capabilities is scarce, we developed a robust data generation pipeline that can both create synthetic problems and make existing human-authored problems suitable for model training. Selecting Quantum Field Theory (QFT) as our primary domain, we generated over 2,500 synthetic problems alongside a curated collection of human-adapted problems sourced from arXiv and standard pedagogical resources. We conduct both Reinforcement Learning (RL) and Supervised Fine-Tuning (SFT) experiments, benchmarking performance gains as well as generalization to other physics domains. We perform an extensive analysis of model chains-of-though before and after fine-tuning, to understand how reasoning errors evolve during RL and SFT. Finally, we publicly release our data pipeline, verifiable QFT training data, and ~200M tokens of QFT reasoning traces.'
date: 2026-04-21
venue: 'Machine Learning: Science and Technology (MLST)'
venue_short: 'MLST Journal'
status: 'Published'
paperurl: 'https://doi.org/10.1088/2632-2153/aea39e'
link: 'https://doi.org/10.1088/2632-2153/aea39e'
additional_venues:
  - name: 'PAI 2026'
    note: 'Peer-reviewed short paper'
    url: 'https://openreview.net/forum?id=iDcaYZICe2'
---

Published in [*Machine Learning: Science and Technology*](https://doi.org/10.1088/2632-2153/aea39e). The preprint is available on [arXiv](https://arxiv.org/abs/2604.18936).

A short version was also accepted at the [2026 Conference on Physics and AI (PAI26)](https://openreview.net/forum?id=iDcaYZICe2) and presented as a poster at Stanford University.
