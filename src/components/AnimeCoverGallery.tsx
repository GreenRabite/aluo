import React, { useState } from "react";
import {
  Box, Button, Image, Link, Modal, ModalBody, ModalCloseButton,
  ModalContent, ModalFooter, ModalHeader, ModalOverlay, Text,
} from "@chakra-ui/react";

type Cover = { id: number | string; title: string; url: string; image: string | null };

type Props = { title: string; image: string | null; covers: Cover[] };

export default function AnimeCoverGallery({ title, image, covers }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const photos = covers.filter((cover) => cover.image);
  const current = photos[index];
  const navigate = (direction: number) => {
    if (photos.length > 1) {
      setIndex((value) => (value + direction + photos.length) % photos.length);
    }
  };

  return (
    <>
      <Button
        variant="unstyled"
        aria-label={`View covers for ${title}`}
        width={{ base: "64px", md: "72px" }}
        height={{ base: "92px", md: "104px" }}
        gridRow={{ md: "1 / 3" }}
        borderRadius="md"
        overflow="hidden"
        onClick={() => { setIndex(0); setIsOpen(true); }}
      >
        <Image
          src={image ?? undefined}
          alt={`${title} cover`}
          width="100%"
          height="100%"
          objectFit="cover"
          loading="lazy"
          decoding="async"
          fallback={
            <Box bg="gray.100" height="100%" display="grid" placeItems="center"
              fontSize="xs" color="gray.600" whiteSpace="normal">No cover</Box>
          }
        />
      </Button>
      {isOpen && (
        <Modal isOpen onClose={() => setIsOpen(false)} size="xl" isCentered>
          <ModalOverlay />
          <ModalContent mx={4} maxH="calc(100dvh - 32px)" overflowY="auto"
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                navigate(event.key === "ArrowRight" ? 1 : -1);
              }
            }}>
            <ModalHeader pr={12}>{title}</ModalHeader>
            <ModalCloseButton />
            <ModalBody textAlign="center">
              {current ? (
                <>
                  <Image
                    key={current.id}
                    src={current.image ?? undefined}
                    alt={`${current.title} cover`}
                    width="100%"
                    height="min(60vh, 600px)"
                    objectFit="contain"
                    fallback={
                      <Box height="min(60vh, 600px)" display="grid" placeItems="center"
                        bg="gray.100" color="gray.600">Cover unavailable</Box>
                    }
                  />
                  <Text mt={4} fontWeight="semibold">
                    <Link href={current.url} isExternal color="teal.700">{current.title}</Link>
                  </Text>
                </>
              ) : <Text>No covers available.</Text>}
            </ModalBody>
            <ModalFooter justifyContent="space-between" gap={3}>
              <Button onClick={() => navigate(-1)} isDisabled={photos.length < 2}
                aria-label="Previous cover">Previous</Button>
              <Text role="status" aria-live="polite" fontSize="sm">
                {photos.length ? `${index + 1} of ${photos.length}` : "0 covers"}
              </Text>
              <Button onClick={() => navigate(1)} isDisabled={photos.length < 2}
                aria-label="Next cover">Next</Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </>
  );
}
