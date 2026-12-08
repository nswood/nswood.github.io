---
layout: home
title: "Blog"
permalink: /blog/
section: blog
---

<section class="rh-blog" aria-labelledby="rh-blog-title">
  <h1 id="rh-blog-title">Blog</h1>
  <ol class="rh-blog-list" role="list">
    {% for post in site.posts %}
      <li>
        <time datetime="{{ post.date | date: '%Y-%m-%d' }}">{{ post.date | date: '%b %-d, %Y' }}</time>
        <h2><a href="{{ post.url | relative_url }}">{{ post.title | escape }}</a></h2>
        {% if post.excerpt %}<p>{{ post.excerpt | markdownify | strip_html | normalize_whitespace | truncatewords: 40 | escape_once }}</p>{% endif %}
      </li>
    {% endfor %}
  </ol>
</section>
