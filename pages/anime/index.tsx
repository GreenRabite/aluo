import React, { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import {
  Box,
  Button,
  Heading,
  Input,
  Select,
  Flex,
  Link,
  Popover,
  PopoverTrigger,
  PopoverBody,
  PopoverCloseButton,
  PopoverContent,
  PopoverHeader,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Text,
} from "@chakra-ui/react";
import type { GetStaticProps } from "next";
import AnimeCoverGallery from "src/components/AnimeCoverGallery";

type FormatTitle = {
  id: number;
  title: string;
  url: string;
  rank: number;
  image: string | null;
  score: number | null;
  votes: number | null;
};

type AnimeListEntry = {
  id: string;
  title: string;
  image: string | null;
  excerpt: string;
  sourceUrl: string;
  formats: { type: string; titles: FormatTitle[] }[];
  weightedScore: number | null;
  ratingVotes: number;
  searchText: string;
};

type AnimePageProps = { anime: AnimeListEntry[] };

export const getStaticProps: GetStaticProps<AnimePageProps> = async () => {
  const { default: exportData } = await import("../../anime-export/franchises.json");
  const { default: details } = await import("src/data/anime-details.json");
  const presentationById = new Map(
    Object.entries(details).map(([title, entry]) => [entry.franchise_id, { title, ...entry }])
  );
  const anime = [...exportData.franchises]
    .sort((a, b) =>
      (b.weighted_score ?? -1) - (a.weighted_score ?? -1) || a.best_rank - b.best_rank
    )
    .map((franchise): AnimeListEntry => {
      const representative = franchise.anime[0];
      const presentation = presentationById.get(franchise.franchise_id);
      const synopsis = representative.synopsis ?? "";
      return {
        id: franchise.franchise_id,
        title: presentation?.title ?? franchise.name,
        image: presentation?.image ?? representative.image_url,
        excerpt: presentation?.excerpt ?? (synopsis.length > 260
          ? synopsis.slice(0, 257).trimEnd() + "…"
          : synopsis),
        sourceUrl: representative.url,
        formats: [...new Set(franchise.anime.map((entry) => entry.type ?? "Other"))]
          .map((type) => ({
            type,
            titles: franchise.anime.filter((entry) => (entry.type ?? "Other") === type)
              .map((entry) => ({
                id: entry.mal_id,
                image: entry.image_url,
                title: entry.title_english || entry.title,
                url: entry.url,
                rank: entry.ranking_snapshot.rank,
                score: entry.score,
                votes: entry.scored_by,
              }))
              .sort((a, b) => a.rank - b.rank),
          })),
        weightedScore: franchise.weighted_score,
        ratingVotes: franchise.total_rating_votes,
        searchText: [franchise.name, presentation?.title, ...franchise.anime.flatMap(entry => [
          entry.title, entry.title_english, entry.title_japanese, ...entry.title_synonyms,
          ...entry.genres.map(genre => genre.name),
        ])].filter(Boolean).join("\n").toLowerCase(),
      };
    });
  return { props: { anime } };
};

const PAGE_SIZE = 100;
const voteFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function RatingBreakdown({ score, titles, franchise }: {
  score: number | null;
  titles: FormatTitle[];
  franchise: string;
}) {
  return (
    <Popover placement="bottom-end" isLazy>
      <PopoverTrigger>
        <Button variant="link" color="teal.700" fontSize="lg" minH="32px"
          aria-label={`Show rating breakdown for ${franchise}`}>
          {score?.toFixed(2) ?? "N/A"}
          <Box as="span" fontSize="sm" fontWeight="normal" ml={1}>/ 10</Box>
        </Button>
      </PopoverTrigger>
      <PopoverContent width="480px" maxW="calc(100vw - 32px)">
        <PopoverHeader fontWeight="semibold" pr={8}>{franchise} ratings</PopoverHeader>
        <PopoverCloseButton />
        <PopoverBody maxH="320px" overflowY="auto">
          <Table size="sm" aria-label={`Rating breakdown for ${franchise}`}>
            <Thead>
              <Tr>
                <Th px={2}>Title</Th>
                <Th px={2} isNumeric>Score</Th>
                <Th px={2} isNumeric>Votes</Th>
              </Tr>
            </Thead>
            <Tbody>
              {titles.map((entry) => (
                <Tr key={entry.id}>
                  <Td px={2}>
                    <Link href={entry.url} isExternal color="teal.700" overflowWrap="anywhere">
                      {entry.title}
                    </Link>
                  </Td>
                  <Td px={2} isNumeric verticalAlign="top">{entry.score?.toFixed(2) ?? "N/A"}</Td>
                  <Td px={2} isNumeric verticalAlign="top"
                    title={entry.votes?.toLocaleString("en-US")}>
                    {entry.votes == null ? "N/A" : voteFormatter.format(entry.votes).replace("K", "k")}
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  );
}

function FormatBadge({ type, titles, franchise }: {
  type: string;
  titles: FormatTitle[];
  franchise: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>();
  const isOpen = hovered || pinned;
  const close = () => { setHovered(false); setPinned(false); };

  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  return (
    <Box
      display="inline-block"
      onKeyDown={(event) => {
        if (event.key === "Escape") close();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
      onMouseEnter={() => {
        clearTimeout(leaveTimer.current);
        setHovered(true);
      }}
      onMouseLeave={() => {
        leaveTimer.current = setTimeout(() => setHovered(false), 150);
      }}
    >
      <Popover isOpen={isOpen} onClose={close} autoFocus={false}
        returnFocusOnClose={false} placement="bottom-end" isLazy>
        <PopoverTrigger>
          <Button
            size="xs"
            colorScheme="teal"
            variant="outline"
            aria-label={`Show ${type} titles for ${franchise}`}
            aria-expanded={isOpen}
            onClick={(event) => {
              event.preventDefault();
              if (pinned) close();
              else setPinned(true);
            }}
          >
            {type}
          </Button>
        </PopoverTrigger>
        <PopoverContent width="400px" maxW="calc(100vw - 32px)">
          <PopoverHeader fontWeight="semibold" pr={8}>{type} titles</PopoverHeader>
          <PopoverCloseButton />
          <PopoverBody maxH="240px" overflowY="auto">
            <Table size="sm" aria-label={`${type} titles for ${franchise}`}>
              <Thead>
                <Tr>
                  <Th px={2} whiteSpace="nowrap">Original rank</Th>
                  <Th px={2}>Title</Th>
                </Tr>
              </Thead>
              <Tbody>
                {titles.map(({ id, title, url, rank }) => (
                  <Tr key={id}>
                    <Td px={2} verticalAlign="top" whiteSpace="nowrap">#{rank}</Td>
                    <Td px={2}>
                      <Link href={url} isExternal color="teal.700" overflowWrap="anywhere">
                        {title}
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </PopoverBody>
        </PopoverContent>
      </Popover>
    </Box>
  );
}

export default function AnimePage({ anime }: AnimePageProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState("All");
  const availableFormats = useMemo(() => [...new Set(anime.flatMap(entry => entry.formats.map(item => item.type)))].sort(), [anime]);
  const filtered = useMemo(() => anime.map((entry, index) => ({ ...entry, index })).filter(entry =>
    entry.searchText.includes(query.trim().toLowerCase()) &&
    (format === "All" || entry.formats.some(item => item.type === format))
  ), [anime, query, format]);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const hasMore = visibleCount < filtered.length;

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!hasMore || !target || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisibleCount((count) => Math.min(count + PAGE_SIZE, filtered.length));
      }
    });

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, visibleCount, filtered]);

  return (
    <Box as="main" px={{ base: 4, md: 8 }} py={{ base: 6, md: 12 }} maxW="1200px" mx="auto">
      <Head>
        <title>Anime | Rabite</title>
      </Head>
      <Heading as="h1" size={{ base: "xl", md: "2xl" }} mb={6} id="anime-heading">
        Anime
      </Heading>
      <Text fontSize="sm" color="gray.600" mb={6}>
        Scores are weighted by rating votes across each franchise’s entries in the top 1,000.
      </Text>
      <Flex gap={3} mb={3} direction={{ base: "column", sm: "row" }}>
        <Input aria-label="Search titles or genres" placeholder="Search titles or genres…" value={query}
          onChange={event => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE); }} />
        <Select aria-label="Filter by format" maxW={{ sm: "240px" }} value={format}
          onChange={event => { setFormat(event.target.value); setVisibleCount(PAGE_SIZE); }}>
          <option value="All">All formats</option>
          {availableFormats.map(type => <option key={type} value={type}>Includes {type}</option>)}
        </Select>
      </Flex>
      <Text fontSize="sm" color="gray.600" mb={6}>
        {filtered.length} results{format !== "All" ? " · Scores include all titles in each franchise" : ""}
      </Text>
      {filtered.length === 0 && <Text py={6}>No matching titles. Try another search or format.</Text>}
      <Box as="ol" aria-labelledby="anime-heading" listStyleType="none" m={0} p={0}>
        {filtered.slice(0, visibleCount).map(({ id, title, image, excerpt, sourceUrl, formats, weightedScore, ratingVotes, index }) => (
          <Box
            as="li"
            key={id}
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
              <AnimeCoverGallery
                title={title}
                image={image}
                covers={formats.flatMap((format) => format.titles).sort((a, b) => a.rank - b.rank)}
              />
              <Link
                href={sourceUrl}
                isExternal
                color="teal.700"
                justifySelf="start"
                alignSelf="center"
                width="fit-content"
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
                {excerpt}
              </Text>
            </Box>
            <Box minW={0} borderTopWidth={{ base: "1px", md: 0 }} pt={{ base: 3, md: 0 }}>
              <Text fontSize="xs" fontWeight="semibold" color="gray.500" mb={1}>
                Weighted score
              </Text>
              <RatingBreakdown
                score={weightedScore}
                franchise={title}
                titles={formats.flatMap((format) => format.titles).sort((a, b) => a.rank - b.rank)}
              />
              <Text fontSize="xs" color="gray.600" mb={3}>
                {voteFormatter.format(ratingVotes).replace("K", "k")} rating votes
              </Text>
              <Box display="flex" flexWrap="wrap" gap={2}>
                {formats.map(({ type, titles }) => (
                  <FormatBadge key={type} type={type} titles={titles} franchise={title} />
                ))}
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
      <Box mt={6} textAlign="center">
        <Text role="status" fontSize="sm" color="gray.600">
          Showing {Math.min(visibleCount, filtered.length)} of {filtered.length} entries
        </Text>
        {hasMore && (
          <Box ref={loadMoreRef} mt={3}>
            <Button
              width={{ base: "full", md: "auto" }}
              minH="44px"
              onClick={() =>
                setVisibleCount((count) => Math.min(count + PAGE_SIZE, filtered.length))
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
