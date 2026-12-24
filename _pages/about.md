---
layout: home
permalink: /
title: "Thinking about data for scientific reasoning"
browser_title: "Nate Woodward"
job_search_email: "nathanielw01@gmail.com"
description: I build datasets and RL environments for science and R&D, post-train specialized models, and study RSI & self-play for science.
author_profile: false
redirect_from:
  - /about/
  - /about.html
---

{% assign research = site.data.home_research %}
<header class="rh-intro">
  <div class="rh-intro-heading">
    <p class="rh-intro-greeting">Hey, I’m Nate.</p>
    <h1>I’m thinking about data for scientific reasoning</h1>
  </div>
  <img class="rh-intro-portrait" src="{{ site.author.avatar | prepend: '/images/' | relative_url }}" alt="Portrait of Nate S. Woodward" width="512" height="512">
  <p>{{ page.description | escape }}</p>
  <dl class="rh-bio">
    <dt>Current</dt>
    <dd>
      <ul>
        <li>
          <span>UW–Madison · Physics PhD</span>
          <span class="rh-bio-date"><time datetime="2025-05">May 2025</time>–present</span>
        </li>
      </ul>
    </dd>
    <dt>Prior</dt>
    <dd>
      <ul>
        <li>
          <span><a href="https://firstprinciples.com/">FirstPrinciples</a> · MTS Research intern, model training</span>
          <span class="rh-bio-date"><time datetime="2026-07">July</time>–<time datetime="2026-12">Dec 2026</time></span>
        </li>
        <li>
          <span><a href="https://iaifi.org/alumni.html">NSF IAIFI</a> · Junior Investigator</span>
          <span class="rh-bio-date"><time datetime="2022-05">May 2022</time>–<time datetime="2025-05">May 2025</time></span>
        </li>
        <li>
          <span>MIT · Physics and Mathematics · Research advisor <a href="https://physics.mit.edu/faculty/philip-harris/">Phil Harris</a></span>
          <span class="rh-bio-date"><time datetime="2021-08">Aug 2021</time>–<time datetime="2025-05">May 2025</time></span>
        </li>
      </ul>
    </dd>
    <dt class="rh-profiles-label">Profiles</dt>
    <dd class="rh-profiles">
      <a href="https://www.linkedin.com/in/{{ site.author.linkedin }}/" title="LinkedIn">
        <img src="{{ '/images/linkedin.svg' | relative_url }}" alt="LinkedIn" width="22" height="22">
      </a>
      <a href="{{ site.author.googlescholar | escape }}" title="Google Scholar">
        <img src="{{ '/images/google-scholar.svg' | relative_url }}" alt="Google Scholar" width="26" height="26">
      </a>
      <a href="https://huggingface.co/{{ site.author.huggingface }}" title="Hugging Face">
        <img src="{{ '/images/hugging-face.svg' | relative_url }}" alt="Hugging Face" width="30" height="30">
      </a>
      <a href="https://github.com/{{ site.author.github }}" title="GitHub">
        <img src="{{ '/images/github.svg' | relative_url }}" alt="GitHub" width="24" height="24">
      </a>
    </dd>
  </dl>
</header>

<div class="rh-notices">
  <section class="rh-job-search" id="job-search" aria-labelledby="rh-job-search-title">
    <h2 id="rh-job-search-title">Job search</h2>
    <p>I’m looking for full-time research or MTS roles in SF or NYC focused on data, RL environments, and post-training, especially for science and R&amp;D. I can start anytime in 2027. <a href="mailto:{{ page.job_search_email | escape }}">Email me</a>.</p>
  </section>

  {% assign featured_post = site.posts | where: "slug", "rl-environments-for-robot-control" | first %}
  {% if featured_post %}
  <a class="rh-post-banner" href="{{ featured_post.url | relative_url }}">
    <span class="rh-post-label">Read my new blog post</span>
    <span class="rh-post-title">{{ featured_post.title | escape }}</span>
    <span class="rh-post-arrow" aria-hidden="true">→</span>
  </a>
  {% endif %}
</div>

<section class="rh-work" aria-labelledby="rh-open-work">
  <h2 id="rh-open-work">Research portfolio</h2>

  <article class="rh-entry" aria-labelledby="rh-data-title">
    <div class="rh-entry-copy">
      <div class="rh-dataset-heading">
        <h3 id="rh-data-title">
          <a class="rh-hub-link" href="{{ research.dataset.url }}">
            VerifiableQFT <img src="{{ '/images/hugging-face.svg' | relative_url }}" alt="on Hugging Face" width="20" height="20">
          </a>
        </h3>
        <a class="rh-dataset-code" href="https://github.com/nswood/VerifiableTPData" title="Generation code">
          <img src="{{ '/images/github.svg' | relative_url }}" alt="Generation code on GitHub" width="20" height="20">
        </a>
        <time class="rh-release-date" datetime="{{ research.dataset.release_date | date: '%Y-%m' }}">{{ research.dataset.release_date | date: '%b %Y' }}</time>
      </div>
      <p>A verifiable dataset for post-training and evaluating language models on quantum field theory (QFT).</p>
    </div>
    <div class="rh-downloads" data-downloads-api="{{ research.dataset.api | escape }}">
      <dl class="rh-metrics">
        <div>
          <dt>30-day downloads</dt>
          <dd data-downloads="downloads">{{ research.dataset.downloads }}</dd>
        </div>
        <div>
          <dt>All-time downloads</dt>
          <dd data-downloads="downloadsAllTime">{{ research.dataset.downloads_all_time }}</dd>
        </div>
        <div><dt>Problems</dt><dd>{{ research.dataset.problems }}</dd></div>
        <div><dt>Reasoning traces</dt><dd>{{ research.dataset.traces }}</dd></div>
        <div><dt>Trace tokens</dt><dd>{{ research.dataset.tokens }}</dd></div>
      </dl>
      <p class="rh-note" data-download-note>Downloads as of {{ research.dataset.snapshot_date | date: "%b %-d, %Y" }}.</p>
    </div>
  </article>

  <article class="rh-entry" aria-labelledby="rh-qft-title" data-qft-charts>
    <div class="rh-entry-copy">
      <div class="rh-entry-heading">
        <h3 id="rh-qft-title"><a href="{{ research.qft.journal }}">Fine-tuning on VerifiableQFT <span class="rh-journal">(MLST Journal)</span></a></h3>
        <time class="rh-release-date" datetime="{{ research.qft.publication_date | date: '%Y-%m' }}">{{ research.qft.publication_date | date: '%b %Y' }}</time>
      </div>
      <p>We compared reinforcement learning and supervised fine-tuning on a 7B model using our VerifiableQFT dataset.</p>
    </div>
    <div class="rh-training-pair">
      <div class="rh-chart-heading">
        <strong id="rh-validation-caption">Easy QFT validation · mean@5</strong>
        <button type="button" data-replay-charts hidden>Replay charts</button>
      </div>
      <div class="rh-training-grid">
        {% assign easy_qft_errors = research.qft.synthetic.first.errors %}
        {% include research-training-chart.html run=research.qft.rl errors=easy_qft_errors end_index=1 %}
        {% include research-training-chart.html run=research.qft.sft errors=easy_qft_errors end_index=2 %}
      </div>
    </div>
    <div class="rh-benchmark-results">
      <div class="rh-chart-heading">
        <strong>Final accuracy · mean@5</strong>
        <ul class="rh-chart-legend" aria-hidden="true">
          {% for series in research.qft.series %}
            <li><span class="rh-bar-{{ series.kind }}"></span>{{ series.name }}</li>
          {% endfor %}
        </ul>
      </div>
      <div class="rh-benchmark-grid">
        {% include research-benchmark-bars.html title="Synthetic QFT" series=research.qft.series results=research.qft.synthetic maximum=70 %}
        {% include research-benchmark-bars.html title="Generalization" series=research.qft.series results=research.qft.benchmarks maximum=40 %}
      </div>
      <p class="rh-note rh-chart-note">Gold marks the highest score in each group. Whiskers show bootstrap standard deviation.</p>
    </div>
  </article>

  <article class="rh-entry" id="quark" aria-labelledby="rh-quark-title" data-quark-benchmarks>
    <div class="rh-entry-copy rh-quark-summary">
      <div class="rh-entry-heading">
        <h3 id="rh-quark-title">
          <a class="rh-hub-link" href="{{ research.quark.collection }}">
            <img src="{{ '/images/firstprinciples-logo.webp' | relative_url }}" alt="FirstPrinciples" width="24" height="24">
            Quark <img src="{{ '/images/hugging-face.svg' | relative_url }}" alt="collection on Hugging Face" width="20" height="20">
          </a>
        </h3>
        <time class="rh-release-date" datetime="{{ research.quark.release_date | date: '%Y-%m' }}">{{ research.quark.release_date | date: '%b %Y' }}</time>
      </div>
      <p>I wrote Quark’s post-training plan, and our team fine-tuned the model on about 200,000 verified solutions across science, math, and coding.</p>
      <div class="rh-downloads" data-downloads-api="{{ research.quark.downloads_api | escape }}" data-model-ids="{{ research.quark.model_ids | jsonify | escape }}">
        <dl class="rh-metrics">
          <div>
            <dt>30-day downloads</dt>
            <dd data-downloads="downloads">{{ research.quark.downloads }}</dd>
          </div>
        </dl>
        <p class="rh-note" data-download-note>Downloads as of {{ research.quark.snapshot_date | date: "%b %-d, %Y" }}.</p>
      </div>
    </div>
    <figure class="rh-quark-comparison">
      <figcaption>
        <strong>Matched benchmark accuracy</strong>
        <span class="rh-chart-actions">
          <button type="button" data-replay-bars hidden>Replay Quark</button>
          <a href="{{ research.quark.url }}#results">Full results</a>
        </span>
      </figcaption>
      {% include research-score-plot.html series=research.quark.series results=research.quark.results %}
    </figure>
    {% assign hle_result = research.quark.results | where: 'id', 'hle' | first %}
    {% include research-hle-frontier.html models=research.quark.frontier model_card=research.quark.url max_parameters=research.quark.frontier_max_parameters base_model=research.quark.series.first baseline=hle_result.values.first %}
  </article>
  <p class="rh-work-note">See my <a href="#publications">publications</a> for more of my research.</p>
</section>

<section class="rh-publications" id="publications" aria-labelledby="rh-publications-title">
  <div class="rh-publications-heading">
    <h2 id="rh-publications-title">Publications</h2>
    <a href="{{ site.author.googlescholar | escape }}">Google Scholar</a>
  </div>
  {% include publication-links.html %}
</section>

<section class="rh-publications" id="open-data" aria-labelledby="rh-open-data-title">
  <div class="rh-publications-heading">
    <h2 id="rh-open-data-title">Open data</h2>
    <a href="https://huggingface.co/{{ site.author.huggingface }}">Hugging Face</a>
  </div>
  <ul class="rh-paper-list">
    <li>
      <a href="https://huggingface.co/datasets/{{ site.author.huggingface }}/elastiqp-rl">ElastiQP RL environment for robot control</a>
      <span class="rh-paper-venues">6,615 checks across 8 test sets</span>
    </li>
    <li>
      <a href="https://huggingface.co/datasets/{{ site.author.huggingface }}/arxiv-data-seeds">arXiv Problem Seeds and Worked Examples</a>
      <span class="rh-paper-venues">9,738 seeds from 606 papers</span>
    </li>
    <li>
      <a href="{{ research.dataset.url }}">VerifiableQFT</a>
      <span class="rh-paper-venues">{{ research.dataset.problems }} quantum field theory problems</span>
    </li>
  </ul>
</section>

<section class="rh-talks" id="talks" aria-labelledby="rh-talks-title">
  <h2 id="rh-talks-title">Talks &amp; Posters</h2>
  {% include talk-links.html %}
</section>
