import React, { useEffect, useRef, useState } from "react";
import Head from "next/head";
import {
  Box,
  Button,
  Heading,
  Image,
  Link,
  Text,
} from "@chakra-ui/react";
import animeDetails from "src/data/anime-details.json";

const anime: { title: keyof typeof animeDetails; originalRanks: number[] }[] = [
  { title: "Frieren: Beyond Journey’s End", originalRanks: [1, 35] },
  { title: "Fullmetal Alchemist", originalRanks: [2] },
  { title: "Steins;Gate", originalRanks: [3, 140, 200] },
  { title: "Attack on Titan", originalRanks: [4, 30, 33, 41, 45, 90, 129, 143] },
  { title: "Chainsaw Man", originalRanks: [5] },
  { title: "Gintama", originalRanks: [6, 7, 12, 13, 15, 19, 27, 28, 39, 47, 152, 160, 194] },
  { title: "Re:Zero", originalRanks: [8] },
  { title: "Hunter x Hunter", originalRanks: [9] },
  { title: "JoJo’s Bizarre Adventure", originalRanks: [10, 123, 161, 162] },
  { title: "Legend of the Galactic Heroes", originalRanks: [11] },
  { title: "One Piece", originalRanks: [14, 62] },
  { title: "Bleach", originalRanks: [16, 40, 69, 84] },
  { title: "Kaguya-sama: Love Is War", originalRanks: [17, 66, 111, 169] },
  { title: "Clannad", originalRanks: [18] },
  { title: "A Silent Voice", originalRanks: [20] },
  { title: "Code Geass", originalRanks: [21, 63] },
  { title: "Fruits Basket", originalRanks: [22, 151] },
  { title: "The Apothecary Diaries", originalRanks: [23, 32, 117] },
  { title: "Monster", originalRanks: [24] },
  { title: "March Comes in Like a Lion", originalRanks: [25] },
  { title: "Black Clover", originalRanks: [26] },
  { title: "Monogatari", originalRanks: [29, 43, 50, 98, 134, 198] },
  { title: "Kingdom", originalRanks: [31, 58, 59, 85] },
  { title: "Ashita no Joe", originalRanks: [34] },
  { title: "Vinland Saga", originalRanks: [36, 46] },
  { title: "Your Name", originalRanks: [37] },
  { title: "Violet Evergarden", originalRanks: [38, 68] },
  { title: "Hajime no Ippo", originalRanks: [42, 79, 110] },
  { title: "Mob Psycho 100", originalRanks: [44, 60, 172] },
  { title: "Haikyu!!", originalRanks: [48, 104, 109, 133] },
  { title: "Spirited Away", originalRanks: [49] },
  { title: "Cowboy Bebop", originalRanks: [51] },
  { title: "86", originalRanks: [52] },
  { title: "Sound! Euphonium", originalRanks: [53] },
  { title: "Takopi’s Original Sin", originalRanks: [54] },
  { title: "Bocchi the Rock!", originalRanks: [55] },
  { title: "Orb: On the Movements of the Earth", originalRanks: [56] },
  { title: "Jiyi Guanli Ju (2026)", originalRanks: [57] },
  { title: "Mushishi", originalRanks: [61, 77, 88, 125, 149] },
  { title: "My Hero Academia", originalRanks: [64] },
  { title: "Ikoku Nikki", originalRanks: [65] },
  { title: "Slam Dunk", originalRanks: [67, 139] },
  { title: "Rurouni Kenshin", originalRanks: [70] },
  { title: "Link Click / Shiguang Dailiren", originalRanks: [71, 115, 199] },
  { title: "Shouwa Genroku Rakugo Shinjuu", originalRanks: [72, 146] },
  { title: "Great Teacher Onizuka", originalRanks: [73] },
  { title: "Lord of Mysteries / Guimi Zhi Zhu", originalRanks: [74, 108] },
  { title: "Jujutsu Kaisen", originalRanks: [75, 124, 177] },
  { title: "Demon Slayer", originalRanks: [76, 92, 148] },
  { title: "The Dangers in My Heart", originalRanks: [78] },
  { title: "Howl’s Moving Castle", originalRanks: [80] },
  { title: "Princess Mononoke", originalRanks: [81] },
  { title: "Uma Musume", originalRanks: [82, 102, 132] },
  { title: "Oshi no Ko", originalRanks: [83, 156, 175] },
  { title: "The Legend of Luo Xiaohei", originalRanks: [86] },
  { title: "To Be Hero X", originalRanks: [87] },
  { title: "Mushoku Tensei: Jobless Reincarnation", originalRanks: [89, 126] },
  { title: "Gurren Lagann", originalRanks: [91, 107] },
  { title: "Your Lie in April", originalRanks: [93] },
  { title: "Chiikawa", originalRanks: [94] },
  { title: "Cyberpunk: Edgerunners", originalRanks: [95] },
  { title: "Fate", originalRanks: [96, 147, 193] },
  { title: "Mo Dao Zu Shi", originalRanks: [97, 197] },
  { title: "Natsume’s Book of Friends", originalRanks: [99, 114, 131, 135, 136, 150] },
  { title: "Ping Pong the Animation", originalRanks: [100] },
  { title: "Heaven Official’s Blessing / Tian Guan Cifu", originalRanks: [101, 187, 188] },
  { title: "Death Note", originalRanks: [103] },
  { title: "Made in Abyss", originalRanks: [105, 118, 120] },
  { title: "Odd Taxi", originalRanks: [106] },
  { title: "Berserk", originalRanks: [112] },
  { title: "Look Back", originalRanks: [113] },
  { title: "Bungo Stray Dogs", originalRanks: [116] },
  { title: "The Melancholy of Haruhi Suzumiya", originalRanks: [119] },
  { title: "Rascal Does Not Dream", originalRanks: [121] },
  { title: "Delicious in Dungeon / Dungeon Meshi", originalRanks: [122] },
  { title: "Nana", originalRanks: [127] },
  { title: "Evangelion", originalRanks: [128, 130] },
  { title: "Wolf Children", originalRanks: [137] },
  { title: "Perfect Blue", originalRanks: [138] },
  { title: "Grave of the Fireflies", originalRanks: [141] },
  { title: "I Want to Eat Your Pancreas", originalRanks: [142] },
  { title: "The Tatami Galaxy", originalRanks: [144] },
  { title: "Battle Through the Heavens / Doupo Cangqiong", originalRanks: [145, 158] },
  { title: "Nippon Sangoku", originalRanks: [153] },
  { title: "Samurai Champloo", originalRanks: [154] },
  { title: "Revue Starlight", originalRanks: [155] },
  { title: "Bakuman", originalRanks: [157] },
  { title: "A Record of a Mortal’s Journey to Immortality", originalRanks: [159] },
  { title: "Ghost in the Shell", originalRanks: [163] },
  { title: "Puella Magi Madoka Magica", originalRanks: [164] },
  { title: "You and I Are Polar Opposites", originalRanks: [165] },
  { title: "Dr. Stone", originalRanks: [166] },
  { title: "Given", originalRanks: [167] },
  { title: "Grand Blue", originalRanks: [168, 195] },
  { title: "The Garden of Sinners / Kara no Kyoukai", originalRanks: [170] },
  { title: "A Place Further Than the Universe", originalRanks: [171] },
  { title: "Solo Leveling", originalRanks: [173] },
  { title: "Laid-Back Camp", originalRanks: [174] },
  { title: "Aria", originalRanks: [176] },
  { title: "Ranking of Kings", originalRanks: [178] },
  { title: "Space Brothers", originalRanks: [179] },
  { title: "Nichijou", originalRanks: [180] },
  { title: "One Punch Man", originalRanks: [181] },
  { title: "Renegade Immortal / Xian Ni", originalRanks: [182] },
  { title: "Assassination Classroom", originalRanks: [183] },
  { title: "Chihayafuru", originalRanks: [184] },
  { title: "Rainbow", originalRanks: [185] },
  { title: "Summer Time Rendering", originalRanks: [186] },
  { title: "Witch Hat Atelier", originalRanks: [189] },
  { title: "The Promised Neverland", originalRanks: [190] },
  { title: "Yu Yu Hakusho", originalRanks: [191] },
  { title: "Banana Fish", originalRanks: [192] },
  { title: "The Fragrant Flower Blooms with Dignity", originalRanks: [196] },
];

const PAGE_SIZE = 20;

export default function AnimePage() {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const hasMore = visibleCount < anime.length;

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!hasMore || !target || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisibleCount((count) => Math.min(count + PAGE_SIZE, anime.length));
      }
    });

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);

  return (
    <Box as="main" px={{ base: 4, md: 8 }} py={{ base: 6, md: 12 }} maxW="1200px" mx="auto">
      <Head>
        <title>Anime | Rabite</title>
      </Head>
      <Heading as="h1" size={{ base: "xl", md: "2xl" }} mb={6} id="anime-heading">
        Anime
      </Heading>
      <Box as="ol" aria-labelledby="anime-heading" listStyleType="none" m={0} p={0}>
        {anime.slice(0, visibleCount).map(({ title, originalRanks }, index) => (
          <Box
            as="li"
            key={title}
            display="grid"
            gridTemplateColumns={{ base: "minmax(0, 1fr)", md: "56px minmax(0, 1fr) 150px" }}
            gap={{ base: 3, md: 5 }}
            p={{ base: 4, md: 5 }}
            mb={4}
            borderWidth="1px"
            borderRadius="lg"
          >
            <Text fontWeight="bold" color="gray.600" fontSize="sm">
              <Box as="span" display={{ base: "inline", md: "none" }}>Rank </Box>
              #{index + 1}
            </Text>
            <Box
              display="grid"
              gridTemplateColumns={{ base: "64px minmax(0, 1fr)", md: "72px minmax(0, 1fr)" }}
              columnGap={4}
              rowGap={3}
              alignItems="start"
              minW={0}
            >
              <Image
                src={animeDetails[title].image}
                alt={`${title} cover`}
                width={{ base: "64px", md: "72px" }}
                height={{ base: "92px", md: "104px" }}
                gridRow={{ md: "1 / 3" }}
                objectFit="cover"
                borderRadius="md"
                loading="lazy"
                decoding="async"
                fallback={
                  <Box
                    width={{ base: "64px", md: "72px" }}
                    height={{ base: "92px", md: "104px" }}
                    gridRow={{ md: "1 / 3" }}
                    bg="gray.100"
                    borderRadius="md"
                    display="grid"
                    placeItems="center"
                    fontSize="xs"
                    color="gray.600"
                    textAlign="center"
                  >
                    No cover
                  </Box>
                }
              />
              <Link
                href={animeDetails[title].sourceUrl}
                isExternal
                color="teal.700"
                minH="44px"
                display="flex"
                alignItems="center"
                overflowWrap="anywhere"
                fontSize={{ base: "md", md: "lg" }}
                lineHeight="short"
              >
                {index < 10 ? <strong>{title}</strong> : title}
              </Link>
              <Text
                gridColumn={{ base: "1 / -1", md: "2" }}
                fontSize="sm"
                lineHeight="tall"
                color="gray.600"
              >
                {animeDetails[title].excerpt}
              </Text>
            </Box>
            <Box minW={0} borderTopWidth={{ base: "1px", md: 0 }} pt={{ base: 3, md: 0 }}>
              <Text fontSize="xs" fontWeight="semibold" color="gray.500" mb={1}>
                Original ranks
              </Text>
              <Text fontSize="sm" color="gray.600" overflowWrap="anywhere">
                {originalRanks.join(", ")}
              </Text>
            </Box>
          </Box>
        ))}
      </Box>
      <Box mt={6} textAlign="center">
        <Text role="status" fontSize="sm" color="gray.600">
          Showing {Math.min(visibleCount, anime.length)} of {anime.length} entries
        </Text>
        {hasMore && (
          <Box ref={loadMoreRef} mt={3}>
            <Button
              width={{ base: "full", md: "auto" }}
              minH="44px"
              onClick={() =>
                setVisibleCount((count) => Math.min(count + PAGE_SIZE, anime.length))
              }
            >
              Load more anime
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
