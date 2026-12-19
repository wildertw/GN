#include <iostream>
#include <string>
#include "greet.h"

int main() {
    char buf[64];
    greet("C and C++", buf, sizeof buf);
    std::cout << std::string(buf) << '\n';
    return 0;
}
