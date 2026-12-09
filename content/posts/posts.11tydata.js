// Defaults for every post. Posts keep their Tumblr URL: /post/<tumblr id>/<slug>/.
export default {
  layout: 'layouts/post.njk',
  tags: ['post'],
  eleventyComputed: {
    permalink: (d) => `/post/${d.tumblr_id}/${d.slug}/`,
    ogImage: (d) => d.photos?.[0]?.src || d.embeds?.find((e) => e.poster)?.poster || '',
  },
};
