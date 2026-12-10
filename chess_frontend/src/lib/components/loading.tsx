const LoadingComponent = () => {
  return (
    <>
      <div class="flex flex-col justify-center items-center min-h-screen">
        <span class="loading loading-bars loading-xl"></span>
        <span class="text-center text-xs font-semibold">Loading...</span>
      </div>
    </>
  );
};

export default LoadingComponent;
