#include "greet.h"
#include <stdio.h>

void greet(const char *name, char *buf, unsigned long size) {
    snprintf(buf, size, "Hello, %s!", name);
}
