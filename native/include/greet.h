#ifndef GREET_H
#define GREET_H

#ifdef __cplusplus
extern "C" {
#endif

/* Writes "Hello, <name>!" into buf (always NUL-terminated if size > 0). */
void greet(const char *name, char *buf, unsigned long size);

#ifdef __cplusplus
}
#endif

#endif /* GREET_H */
