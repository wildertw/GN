cmake_minimum_required(VERSION 3.16)
project(gn_native LANGUAGES C CXX)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)

# C library
add_library(greet src/greet.c)
target_include_directories(greet PUBLIC include)

# C++ executable that links the C library
add_executable(app src/main.cpp)
target_link_libraries(app PRIVATE greet)

if(NOT MSVC)
  target_compile_options(greet PRIVATE -Wall -Wextra)
  target_compile_options(app PRIVATE -Wall -Wextra)
endif()
