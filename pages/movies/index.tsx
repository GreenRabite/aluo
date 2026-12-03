import React, { useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import type { GetStaticProps } from "next";
import {
  Box, Button, Heading, Image, Input, Link, Select, Text, Flex,
  Popover, PopoverTrigger, PopoverContent, PopoverHeader, PopoverCloseButton,
  PopoverBody, Table, Thead, Tbody, Tr, Th, Td,
} from "@chakra-ui/react";
import AnimeCoverGallery from "src/components/AnimeCoverGallery";

type Title = {
  id: string; title: string; url: string; image: string | null;
  type: string; rank: number; year: number | null; score: number; votes: number;
};
type Franchise = {
  id: string; name: string; score: number; votes: number; synopsis: string;
  genres: string[]; reason: string; titles: Title[];
};
type Props = { franchises: Franchise[]; retrievedAt: string };

export const getStaticProps: GetStaticProps<Props> = async () => {
  const { default: data } = await import("../../imdb-export/franchises.json");
  return { props: {
    retrievedAt: data.metadata.sources[0].retrieved_at.slice(0, 10),
    franchises: data.franchises.map(group => ({
      id: group.franchise_id, name: group.name, score: group.weighted_score,
      votes: group.total_rating_votes, reason: group.grouping_reason,
      synopsis: (group.titles.find(title => title.synopsis)?.synopsis ?? "").slice(0, 280),
      genres: [...new Set(group.titles.flatMap(title => title.genres))],
      titles: group.titles.map(title => ({
        id: title.imdb_id, title: title.title, url: title.url, image: title.image_url,
        type: title.type, rank: title.selection_rank, year: title.year,
        score: title.score, votes: title.scored_by,
      })),
    })),
  } };
};

const PAGE_SIZE = 100;

const compact = (votes: number) => new Intl.NumberFormat("en-US", {
  notation: "compact", maximumFractionDigits: 1,
}).format(votes).replace("K", "k");

function Breakdown({ group }: { group: Franchise }) {
  const titles = group.titles;
  return (
    <Popover isLazy placement="bottom-end">
      <PopoverTrigger>
        <Button variant="link" color="teal.700" fontSize="lg" minH="32px"
          aria-label={`Rating breakdown for ${group.name}`}>
          {group.score.toFixed(2)}
          <Box as="span" fontSize="sm" fontWeight="normal" ml={1}>/ 10</Box>
        </Button>
      </PopoverTrigger>
      <PopoverContent width="600px" maxW="calc(100vw - 32px)">
        <PopoverHeader pr={8} fontWeight="semibold">{group.name}</PopoverHeader>
        <PopoverCloseButton />
        <PopoverBody maxH="400px" overflow="auto">
          <Text fontSize="sm" mb={3}>{group.reason}</Text>
          <Table size="sm" aria-label={`Titles in ${group.name}`}>
            <Thead><Tr><Th>Title</Th><Th>Catalog rank</Th><Th isNumeric>Score</Th><Th isNumeric>Votes</Th></Tr></Thead>
            <Tbody>{titles.map(title => (
              <Tr key={title.id}>
                <Td><Link href={title.url} isExternal color="teal.700">{title.title}</Link>
                  <Text fontSize="sm" color="gray.600">{title.year}</Text></Td>
                <Td whiteSpace="nowrap">{title.type} #{title.rank}</Td>
                <Td isNumeric>{title.score.toFixed(1)}</Td>
                <Td isNumeric title={title.votes.toLocaleString("en-US")}>{compact(title.votes)}</Td>
              </Tr>
            ))}</Tbody>
          </Table>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  );
}

function FormatBadge({ type, titles, franchise }: {
  type: string;
  titles: Title[];
  franchise: string;
}) {
  const label = type === "TV" ? "TV show" : type;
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
            aria-label={`Show ${label} titles for ${franchise}`}
            aria-expanded={isOpen}
            onClick={(event) => {
              event.preventDefault();
              if (pinned) close();
              else setPinned(true);
            }}
          >
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent width="400px" maxW="calc(100vw - 32px)">
          <PopoverHeader fontWeight="semibold" pr={8}>{label} titles</PopoverHeader>
          <PopoverCloseButton />
          <PopoverBody maxH="240px" overflowY="auto">
            <Table size="sm" aria-label={`${type} titles for ${franchise}`}>
              <Thead>
                <Tr>
                  <Th px={2} whiteSpace="nowrap">Catalog rank</Th>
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

export default function MoviesPage({ franchises }: Props) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("All");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filtered = useMemo(() => franchises.filter(group =>
    (type === "All" || group.titles.some(title => title.type === type)) &&
    [group.name, ...group.titles.map(title => title.title), ...group.genres]
      .some(value => value.toLowerCase().includes(query.trim().toLowerCase()))
  ), [franchises, query, type]);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const hasMore = limit < filtered.length;
  useEffect(() => {
    const target = loadMoreRef.current;
    if (!hasMore || !target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setLimit(count => Math.min(count + PAGE_SIZE, filtered.length));
      }
    }, { rootMargin: "200px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, limit, filtered]);

  return (
    <Box as="main" maxW="1200px" mx="auto" px={{ base: 4, md: 8 }} py={{ base: 6, md: 12 }}>
      <Head><title>Movies &amp; TV | Rabite</title><meta name="description" content="Explore highly rated movies and TV shows with at least 20,000 IMDb rating votes, grouped by franchise with vote-weighted ratings." /></Head>
      <Link href="/" color="teal.700">← Home</Link>
      <Heading as="h1" id="movies-heading" size={{ base: "xl", md: "2xl" }} mt={6}>Movies &amp; TV</Heading>
      <Text mt={3} fontSize="sm" color="gray.600">
        IMDb’s top movies and TV shows, grouped by franchise and ranked by weighted score.
      </Text>
      <Flex gap={3} mt={6} direction={{ base: "column", sm: "row" }}>
        <Input aria-label="Search titles or genres" placeholder="Search titles or genres…" value={query}
          onChange={event => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} />
        <Select aria-label="Filter by format" maxW={{ sm: "240px" }} value={type}
          onChange={event => { setType(event.target.value); setLimit(PAGE_SIZE); }}>
          <option value="All">All formats</option><option value="Movie">Includes movies</option><option value="TV">Includes TV</option>
        </Select>
      </Flex>
      <Text mt={3} fontSize="sm" color="gray.600">{filtered.length} results{type !== "All" ? " · Scores include all titles in each franchise" : ""}</Text>
      <Box as="ol" aria-labelledby="movies-heading" listStyleType="none" m={0} mt={6} p={0}>
        {filtered.slice(0, limit).map(group => {
          const rank = franchises.indexOf(group) + 1;
          return (
            <Box as="li" key={group.id} display="grid"
              gridTemplateColumns={{ base: "minmax(0, 1fr)", md: "56px minmax(0, 1fr) 150px" }}
              gap={{ base: 3, md: 5 }} p={{ base: 4, md: 5 }} mb={4}
              borderWidth="1px" borderRadius="lg">
              <Text fontWeight="bold" color="gray.600" fontSize="sm" title="Combined weighted-score rank">
                <Box as="span" display={{ base: "inline", md: "none" }}>Rank </Box>#{rank}
              </Text>
              <Box display="grid"
                gridTemplateColumns={{ base: "64px minmax(0, 1fr)", md: "72px minmax(0, 1fr)" }}
                columnGap={4} rowGap={3} alignItems="start" minW={0}>
                <AnimeCoverGallery title={group.name} image={group.titles.find(title => title.image)?.image ?? null} covers={group.titles} />
                <Link href={group.titles[0].url} isExternal color="teal.700"
                  justifySelf="start" alignSelf="center" width="fit-content" overflowWrap="anywhere"
                  fontSize={{ base: "md", md: "lg" }} lineHeight="short">
                  {rank <= 10 ? <strong>{group.name}</strong> : group.name}
                </Link>
                <Box gridColumn={{ base: "1 / -1", md: "2" }} fontSize="sm" lineHeight="tall" color="gray.600">
                  <Text>{group.synopsis}</Text>
                  <Text mt={2}>{group.genres.join(" · ")}</Text>
                </Box>
              </Box>
              <Box minW={0} borderTopWidth={{ base: "1px", md: 0 }} pt={{ base: 3, md: 0 }}>
                <Text fontSize="xs" fontWeight="semibold" color="gray.500" mb={1}>Weighted score</Text>
                <Breakdown group={group} />
                <Text fontSize="xs" color="gray.600" mb={3} title={group.votes.toLocaleString("en-US")}>
                  {compact(group.votes)} rating votes
                </Text>
                <Flex gap={2} wrap="wrap">
                  {[...new Set(group.titles.map(title => title.type))].map(format => <FormatBadge key={format} type={format} franchise={group.name} titles={group.titles.filter(title => title.type === format)} />)}
                </Flex>
              </Box>
            </Box>
          );
        })}
      </Box>
      {filtered.length === 0 && <Text py={10}>No matching titles. Try another search or format.</Text>}
      <Box mt={6} textAlign="center">
        <Text role="status" fontSize="sm" color="gray.600">
          Showing {Math.min(limit, filtered.length)} of {filtered.length} entries
        </Text>
        {hasMore && <Box ref={loadMoreRef} mt={3}>
          <Button width={{ base: "full", md: "auto" }} minH="44px"
            onClick={() => setLimit(count => Math.min(count + PAGE_SIZE, filtered.length))}>
            Load more movies &amp; TV
          </Button>
        </Box>}
      </Box>
      <Box as="footer" mt={8} fontSize="sm" color="gray.600" textAlign="center" aria-label="Metadata credits">
        <Link href="https://www.themoviedb.org" isExternal display="inline-block" aria-label="The Movie Database">
          <Image src="/images/tmdb-logo.svg" alt="TMDB" width="100px" height="auto" mx="auto" />
        </Link>
        <Text mt={2}>This product uses the TMDB API but is not endorsed or certified by TMDB.</Text>
        <Text mt={2}>
          Additional TV metadata from <Link href="https://www.tvmaze.com" isExternal color="teal.700">TVmaze</Link>
          {" · "}<Link href="https://creativecommons.org/licenses/by-sa/4.0/" isExternal color="teal.700">CC BY-SA</Link>
        </Text>
      </Box>
    </Box>
  );
}
