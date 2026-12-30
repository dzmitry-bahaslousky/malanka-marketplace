# Making the picture with an image generator

## The words are added afterwards

Generators misspell, above all outside English. Ask for a picture **without any text**, and leave calm empty room where the words will stand. Then put the words on top as real text:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 560" width="1200" height="560">
  <image href="scene.png" width="1200" height="560" preserveAspectRatio="xMidYMid slice"/>
  <text x="80" y="110" font-family="Arial, sans-serif" font-weight="700" font-size="44" fill="#17323a">back of the line!</text>
</svg>
```

`scripts/render.mjs` puts the local image into the PNG. Hand over the PNG, and keep the scene and this file next to it so that the words can be changed. A word that belongs to an object (a sign, a button) may be asked for in the picture if it is short: then check it letter by letter.

## What to ask for

Write it as a description of what is seen, in this order:

1. **The scene and the moment:** who does what to whom, and what goes wrong or right.
2. **What must be seen at first sight,** and what stays small and quiet.
3. **Where the picture is empty,** for the words.
4. **The style, from the place:** the exact colours, flat or painted, how playful. The same words for every picture of one series.
5. **What must not be there:** no text, letters, numbers, logos or watermark; nothing that is not named.

Describe a style, do not name a living artist. If there are pictures in the project already, give one as a reference when the tool can take it.

The description goes to the company behind the generator. Leave out names, figures and internal terms of the text: the scene does not need them.

## Checking

Open the result. Beside the three kinds of trouble in `SKILL.md`, count: hands, legs, the things that have to be a certain number. Ask for a change of one thing at a time and name what must stay. After three attempts without a clear scene, change the scene.

If the picture was saved in a folder of the tool, copy it into the project.
