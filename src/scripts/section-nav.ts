// Marks, in the text list's Section index, the Section being read. Without JavaScript the index is still plain links.
const links = [...document.querySelectorAll<HTMLAnchorElement>("[data-section-nav] a")];
const linkOf = new Map(links.map((link) => [link.hash.slice(1), link]));

// A thin band near the top of the window: the Section crossing it is the one being read.
const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      const link = linkOf.get(target.id);
      if (isIntersecting) link?.setAttribute("aria-current", "location");
      else link?.removeAttribute("aria-current");
    }
  },
  { rootMargin: "-20% 0px -79% 0px" },
);
for (const id of linkOf.keys()) {
  const section = document.getElementById(id);
  if (section) observer.observe(section);
}
